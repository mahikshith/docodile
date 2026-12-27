package com.docodile.invoices;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.AccountPicker;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Asks the phone for a key to the person's own Google Drive. The phone keeps the login; the page only gets
 * a key that lasts an hour, and asks again without anyone noticing.
 *
 * authorize({ scopes: [], email?, ask }): { token } or {} when the person has to be asked first and `ask` is off.
 * Fails with CLOSED when they turned back, NOT_SET_UP when Google doesn't know this app and its signature.
 * forget({ token }) drops a key that Google refused.
 */
@CapacitorPlugin(name = "Google")
public class GooglePlugin extends Plugin {

    private static final String GOOGLE = "com.google";

    private ActivityResultLauncher<Intent> picker;
    private ActivityResultLauncher<IntentSenderRequest> consent;
    // The call that waits for one of the two windows.
    private PluginCall waiting;

    @Override
    public void load() {
        picker = getBridge().registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::picked);
        consent = getBridge().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::agreed);
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        String email = call.getString("email", "");
        if (!email.isEmpty()) {
            request(call, email);
        } else if (!Boolean.TRUE.equals(call.getBoolean("ask", false))) {
            call.resolve();
        } else {
            // The first time, the person says which account.
            getActivity().runOnUiThread(() -> {
                if (busy(call)) return;
                waiting = call;
                picker.launch(
                    AccountPicker.newChooseAccountIntent(
                        new AccountPicker.AccountChooserOptions.Builder().setAllowableAccountsTypes(Collections.singletonList(GOOGLE)).setAlwaysShowAccountPicker(true).build()
                    )
                );
            });
        }
    }

    @PluginMethod
    public void forget(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) {
            call.resolve();
            return;
        }
        Identity.getAuthorizationClient(getActivity())
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener((done) -> call.resolve());
    }

    private void picked(ActivityResult result) {
        PluginCall call = take();
        if (call == null) return;
        String email = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME) : null;
        if (email == null) call.reject("Closed", "CLOSED");
        else request(call, email);
    }

    private void request(PluginCall call, String email) {
        List<Scope> scopes = new ArrayList<>();
        JSArray asked = call.getArray("scopes", new JSArray());
        for (int i = 0; i < asked.length(); i++) scopes.add(new Scope(asked.optString(i)));
        AuthorizationRequest request = AuthorizationRequest.builder().setRequestedScopes(scopes).setAccount(new Account(email, GOOGLE)).build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(request)
            .addOnSuccessListener((result) -> {
                if (!result.hasResolution()) {
                    give(call, result);
                } else if (!Boolean.TRUE.equals(call.getBoolean("ask", false)) || result.getPendingIntent() == null) {
                    call.resolve();
                } else if (!busy(call)) {
                    waiting = call;
                    consent.launch(new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build());
                }
            })
            .addOnFailureListener((error) -> refuse(call, error));
    }

    private void agreed(ActivityResult result) {
        PluginCall call = take();
        if (call == null) return;
        try {
            give(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData()));
        } catch (ApiException error) {
            refuse(call, error);
        }
    }

    private void give(PluginCall call, AuthorizationResult result) {
        JSObject answer = new JSObject();
        answer.put("token", result.getAccessToken());
        call.resolve(answer);
    }

    private void refuse(PluginCall call, Exception error) {
        int code = error instanceof ApiException ? ((ApiException) error).getStatusCode() : CommonStatusCodes.ERROR;
        String name = code == CommonStatusCodes.CANCELED ? "CLOSED" : code == CommonStatusCodes.DEVELOPER_ERROR ? "NOT_SET_UP" : "FAILED";
        call.reject("Google said no (" + code + ")", name, error);
    }

    private boolean busy(PluginCall call) {
        if (waiting == null) return false;
        call.reject("Closed", "CLOSED");
        return true;
    }

    private PluginCall take() {
        PluginCall call = waiting;
        waiting = null;
        return call;
    }
}
