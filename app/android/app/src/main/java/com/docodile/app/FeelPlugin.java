package com.docodile.app;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The phone's own touch feedback (View.performHapticFeedback), for the app's
 * haptics vocabulary. These are the short, crisp clicks Android tunes for each
 * phone, and they follow the person's "Touch feedback" setting. The Haptics
 * plugin only plays fixed vibrations (a 100 ms buzz for a selection), so the
 * page uses this first and falls back to Haptics when it is missing.
 *
 * play({ kind }) with kind: tick, press, snap, success, warning, error, thud.
 */
@CapacitorPlugin(name = "Feel")
public class FeelPlugin extends Plugin {

    @PluginMethod
    public void play(PluginCall call) {
        final int constant = constantFor(call.getString("kind", "tick"));
        getBridge().executeOnMainThread(() -> {
            WebView view = getBridge().getWebView();
            if (view != null) view.performHapticFeedback(constant);
            call.resolve();
        });
    }

    private static int constantFor(String kind) {
        boolean r = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R;
        boolean u = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE;
        switch (kind) {
            case "press":
                return HapticFeedbackConstants.VIRTUAL_KEY;
            case "snap":
                return u ? HapticFeedbackConstants.GESTURE_THRESHOLD_ACTIVATE : HapticFeedbackConstants.CLOCK_TICK;
            case "success":
                return r ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY;
            case "warning":
            case "error":
                return r ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS;
            case "thud":
                return HapticFeedbackConstants.LONG_PRESS;
            default:
                return HapticFeedbackConstants.CLOCK_TICK;
        }
    }
}
