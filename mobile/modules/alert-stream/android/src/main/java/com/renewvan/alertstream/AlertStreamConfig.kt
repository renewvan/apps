package com.renewvan.alertstream

import android.content.Context
import android.content.SharedPreferences

/** The hub the service streams from, kept so it restarts on its own after a reboot or an update. */
data class AlertStreamConfig(val url: String, val token: String, val openUrl: String) {
  fun save(context: Context) {
    val prefs = prefs(context)
    val edit = prefs.edit().putString(URL, url).putString(TOKEN, token).putString(OPEN_URL, openUrl)
    // Another hub's ids mean nothing to this one: catch up from now.
    if (prefs.getString(URL, null) != url) edit.remove(LAST_ID)
    edit.apply()
  }

  companion object {
    private const val URL = "url"
    private const val TOKEN = "token"
    private const val OPEN_URL = "openUrl"
    const val LAST_ID = "lastId"

    fun prefs(context: Context): SharedPreferences =
      context.getSharedPreferences("renewvan.alertStream", Context.MODE_PRIVATE)

    fun read(context: Context): AlertStreamConfig? {
      val prefs = prefs(context)
      val url = prefs.getString(URL, null) ?: return null
      val token = prefs.getString(TOKEN, null) ?: return null
      return AlertStreamConfig(url, token, prefs.getString(OPEN_URL, null) ?: "")
    }

    /** Forgets the hub and where the stream was, so a later start catches up from then. */
    fun clear(context: Context) {
      prefs(context).edit().remove(URL).remove(TOKEN).remove(OPEN_URL).remove(LAST_ID).apply()
    }
  }
}
