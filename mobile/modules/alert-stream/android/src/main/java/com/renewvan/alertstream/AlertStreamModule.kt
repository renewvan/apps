package com.renewvan.alertstream

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AlertStreamModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AlertStream")

    Function("start") { url: String, token: String, openUrl: String ->
      AlertStreamConfig(url, token, openUrl).save(context)
      AlertStreamService.start(context)
      val prefs = AlertStreamConfig.prefs(context)
      if (!prefs.getBoolean(ASKED_BATTERY, false) && !ignoringBatteryOptimizations()) {
        prefs.edit().putBoolean(ASKED_BATTERY, true).apply()
        requestIgnoreBatteryOptimizations()
      }
    }

    Function("stop") {
      AlertStreamConfig.clear(context)
      context.stopService(Intent(context, AlertStreamService::class.java))
    }

    Function("isIgnoringBatteryOptimizations") { ignoringBatteryOptimizations() }

    Function("requestIgnoreBatteryOptimizations") { requestIgnoreBatteryOptimizations() }
  }

  private fun ignoringBatteryOptimizations(): Boolean {
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    return power.isIgnoringBatteryOptimizations(context.packageName)
  }

  private fun requestIgnoreBatteryOptimizations() {
    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
    val activity = appContext.currentActivity
    if (activity != null) activity.startActivity(intent)
    else context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  private companion object {
    const val ASKED_BATTERY = "askedBattery"
  }
}
