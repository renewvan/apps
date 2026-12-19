package com.renewvan.alertstream

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Holds the hub's ntfy JSON stream (hub ADR 0041) and posts each pushed alert as a notification.
 * One notification per ntfy `sequence_id`: an update replaces it, `message_clear` takes it down.
 * After a drop it reconnects with `since=<last id>`, so ntfy's cache replays what it missed.
 */
class AlertStreamService : Service() {
  @Volatile private var worker: Thread? = null
  @Volatile private var connection: HttpURLConnection? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val config = AlertStreamConfig.read(this)
    if (config == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    createChannels()
    ServiceCompat.startForeground(
      this,
      SERVICE_NOTIFICATION_ID,
      NotificationCompat.Builder(this, CHANNEL_SERVICE)
        .setSmallIcon(smallIcon())
        .setContentTitle("Listening for van alerts")
        .setPriority(NotificationCompat.PRIORITY_MIN)
        .setOngoing(true)
        .setContentIntent(openApp(config.openUrl, 0))
        .build(),
      if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING else 0,
    )
    // Only now: Android refuses to delete a channel while the service notification is still on it.
    if (Build.VERSION.SDK_INT >= 26) {
      runCatching { getSystemService(NotificationManager::class.java).deleteNotificationChannel(OLD_CHANNEL_SERVICE) }
    }
    stopWorker()
    worker = Thread({ run(config) }, "AlertStream").also { it.start() }
    return START_STICKY
  }

  override fun onDestroy() {
    stopWorker()
    super.onDestroy()
  }

  private fun stopWorker() {
    worker?.interrupt()
    // A blocked socket read ignores the interrupt; closing the connection ends it.
    connection?.disconnect()
    worker = null
  }

  private fun run(config: AlertStreamConfig) {
    var backoff = MIN_BACKOFF_MS
    while (!Thread.currentThread().isInterrupted) {
      try {
        stream(config) { backoff = MIN_BACKOFF_MS }
      } catch (e: Exception) {
        if (Thread.currentThread().isInterrupted) return
        Log.w(TAG, "stream dropped: ${e.message}")
      }
      try {
        Thread.sleep(backoff)
      } catch (e: InterruptedException) {
        return
      }
      backoff = minOf(backoff * 2, MAX_BACKOFF_MS)
    }
  }

  private fun stream(config: AlertStreamConfig, onOpen: () -> Unit) {
    val prefs = AlertStreamConfig.prefs(this)
    val since = prefs.getString(AlertStreamConfig.LAST_ID, null)
    val url = "${config.url}/alerts/json" + (if (since != null) "?since=$since" else "")
    val conn = URL(url).openConnection() as HttpURLConnection
    connection = conn
    try {
      conn.connectTimeout = 15_000
      // ntfy sends a keepalive every 45 s: a longer silence is a dead link.
      conn.readTimeout = 90_000
      conn.setRequestProperty("Authorization", "Bearer ${config.token}")
      if (conn.responseCode != 200) throw IOException("ntfy answered ${conn.responseCode}")
      onOpen()
      conn.inputStream.bufferedReader().forEachLine { line ->
        // A restart replaced this worker: stop before it posts twice.
        if (Thread.currentThread().isInterrupted) throw InterruptedException()
        if (line.isBlank()) return@forEachLine
        val message = JSONObject(line)
        if (handle(config, message)) prefs.edit().putString(AlertStreamConfig.LAST_ID, message.optString("id")).apply()
      }
    } finally {
      conn.disconnect()
    }
  }

  /** Shows or clears one ntfy event; true when it was a message the stream should resume after. */
  private fun handle(config: AlertStreamConfig, message: JSONObject): Boolean {
    val tag = message.optString("sequence_id").ifEmpty { message.optString("id") }
    when (message.optString("event")) {
      "message" -> post(config, tag, message)
      "message_clear", "message_delete" -> NotificationManagerCompat.from(this).cancel(tag, ALERT_NOTIFICATION_ID)
      else -> return false // open, keepalive
    }
    return true
  }

  private fun post(config: AlertStreamConfig, tag: String, message: JSONObject) {
    val title = message.optString("title").ifEmpty { "Renewvan" }
    val body = message.optString("message")
    // ntfy priority: 1-2 is the quiet "camera unreachable / back", 4-5 the person and core alerts.
    val quiet = message.optInt("priority", 3) <= 2
    val click = message.optString("click")
    // A person alert's link names its Detection (`…/frigate/explore?event_id=<id>`): open it in the
    // app, not the browser (hub#297). Any other link still opens as it is.
    val detection = Uri.parse(click).getQueryParameter("event_id")
    val tap =
      if (detection != null && config.openUrl.endsWith("/alerts")) {
        openApp(
          config.openUrl.removeSuffix("/alerts") + "/settings/detection?id=" + Uri.encode(detection),
          tag.hashCode(),
        )
      } else if (click.isNotEmpty()) {
        PendingIntent.getActivity(
          this,
          tag.hashCode(),
          Intent(Intent.ACTION_VIEW, Uri.parse(click)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
      } else {
        openApp(config.openUrl, tag.hashCode())
      }
    val builder =
      NotificationCompat.Builder(this, if (quiet) CHANNEL_QUIET else CHANNEL_ALERTS)
        .setSmallIcon(smallIcon())
        .setColor(accent())
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(if (quiet) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)
        .setWhen(message.optLong("time", System.currentTimeMillis() / 1000) * 1000)
        .setShowWhen(true)
        .setOnlyAlertOnce(true)
        .setAutoCancel(true)
        .setContentIntent(tap)
    snapshot(config, message)?.let {
      builder.setLargeIcon(it).setStyle(NotificationCompat.BigPictureStyle().bigPicture(it).setSummaryText(body))
    }
    try {
      NotificationManagerCompat.from(this).notify(tag, ALERT_NOTIFICATION_ID, builder.build())
    } catch (e: SecurityException) {
      Log.w(TAG, "notifications not allowed")
    }
  }

  /** A person Detection's attached snapshot, or null: the alert still posts without it. */
  private fun snapshot(config: AlertStreamConfig, message: JSONObject): Bitmap? {
    val attachment = message.optJSONObject("attachment") ?: return null
    if (!attachment.optString("type").startsWith("image/")) return null
    return try {
      val conn = URL(attachment.optString("url")).openConnection() as HttpURLConnection
      try {
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.setRequestProperty("Authorization", "Bearer ${config.token}")
        if (conn.responseCode == 200) conn.inputStream.use { BitmapFactory.decodeStream(it) } else null
      } finally {
        conn.disconnect()
      }
    } catch (e: Exception) {
      null
    }
  }

  private fun openApp(openUrl: String, requestCode: Int): PendingIntent {
    val link = Intent(Intent.ACTION_VIEW, Uri.parse(openUrl)).setPackage(packageName)
    // A link this build has no scheme for (a dev build on another variant's server) just opens the app.
    val intent =
      if (openUrl.isNotEmpty() && link.resolveActivity(packageManager) != null) link
      else packageManager.getLaunchIntentForPackage(packageName) ?: Intent()
    return PendingIntent.getActivity(
      this,
      requestCode,
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }

  /** expo-notifications' icon colour (app.json), or none. */
  private fun accent(): Int {
    val id = resources.getIdentifier("notification_icon_color", "color", packageName)
    return if (id != 0) getColor(id) else NotificationCompat.COLOR_DEFAULT
  }

  /** expo-notifications' monochrome icon, else the app icon. */
  private fun smallIcon(): Int {
    val id = resources.getIdentifier("notification_icon", "drawable", packageName)
    return if (id != 0) id else applicationInfo.icon
  }

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = getSystemService(NotificationManager::class.java)
    // `alerts` is also the channel the app's own (link) alerts use; creating it again changes nothing.
    manager.createNotificationChannel(NotificationChannel(CHANNEL_ALERTS, "Alerts", NotificationManager.IMPORTANCE_HIGH))
    manager.createNotificationChannel(NotificationChannel(CHANNEL_QUIET, "Quiet alerts", NotificationManager.IMPORTANCE_LOW))
    // No launcher dot for the always-on service notification: a channel's badge setting is fixed once
    // created, so it moved to a new channel (the old one is deleted in `onStartCommand`).
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL_SERVICE, "Alert connection", NotificationManager.IMPORTANCE_MIN)
        .apply { setShowBadge(false) },
    )
  }

  companion object {
    private const val TAG = "AlertStream"
    private const val CHANNEL_ALERTS = "alerts"
    private const val CHANNEL_QUIET = "alerts-quiet"
    private const val CHANNEL_SERVICE = "alert-connection"
    private const val OLD_CHANNEL_SERVICE = "alert-stream"
    private const val SERVICE_NOTIFICATION_ID = 0x7e1
    private const val ALERT_NOTIFICATION_ID = 0x7e2
    private const val MIN_BACKOFF_MS = 5_000L
    private const val MAX_BACKOFF_MS = 60_000L

    fun start(context: Context) {
      ContextCompat.startForegroundService(context, Intent(context, AlertStreamService::class.java))
    }
  }
}
