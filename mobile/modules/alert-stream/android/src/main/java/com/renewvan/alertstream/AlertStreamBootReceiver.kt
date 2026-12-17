package com.renewvan.alertstream

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Brings the stream back after a reboot or an app update, if the app had started it. */
class AlertStreamBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (AlertStreamConfig.read(context) != null) AlertStreamService.start(context)
  }
}
