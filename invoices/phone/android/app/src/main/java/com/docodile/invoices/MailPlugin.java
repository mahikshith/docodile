package com.docodile.invoices;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;

/**
 * Opens the person's mail app on a new message with everything in place. They press send there.
 *
 * compose({ to: [], subject, body, uri? }): uri is a file in this app's cache folder.
 * Fails with the code NO_APP when the phone has no mail app.
 */
@CapacitorPlugin(name = "Mail")
public class MailPlugin extends Plugin {

    @PluginMethod
    public void compose(PluginCall call) {
        JSArray list = call.getArray("to", new JSArray());
        String[] to = new String[list.length()];
        for (int i = 0; i < to.length; i++) to[i] = list.optString(i);

        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("application/pdf");
        // Only apps that handle mailto: are offered, but they get the file as well.
        intent.setSelector(new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")));
        intent.putExtra(Intent.EXTRA_EMAIL, to);
        intent.putExtra(Intent.EXTRA_SUBJECT, call.getString("subject", ""));
        intent.putExtra(Intent.EXTRA_TEXT, call.getString("body", ""));
        try {
            String uri = call.getString("uri");
            if (uri != null) {
                File file = new File(String.valueOf(Uri.parse(uri).getPath())).getCanonicalFile();
                if (!file.getPath().startsWith(getContext().getCacheDir().getCanonicalPath() + File.separator)) {
                    call.reject("That file can't be sent");
                    return;
                }
                Uri shared = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                intent.putExtra(Intent.EXTRA_STREAM, shared);
                intent.setClipData(ClipData.newRawUri("", shared));
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No mail app", "NO_APP");
        } catch (IOException | IllegalArgumentException e) {
            call.reject("That file can't be sent", e);
        }
    }
}
