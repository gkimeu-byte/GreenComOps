package ke.co.greencom.ops;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

/**
 * Opens the Green Com Marketing & Bids Control Centre full screen as a Trusted Web Activity.
 * Ownership is proven by /.well-known/assetlinks.json on the site, so no address bar is shown.
 * Sign-in is the normal Microsoft 365 page in the browser engine. Falls back to the browser
 * if no TWA-capable browser (e.g. Chrome) is installed.
 */
public class LauncherActivity extends Activity {

    private static final int BRAND = Color.parseColor("#1E6041");

    private CustomTabsServiceConnection connection;
    private boolean launched = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (launched) return;
        Uri url = targetUrl(getIntent());
        String browser = CustomTabsClient.getPackageName(this, null);
        if (browser == null) {
            openInBrowser(url);
            return;
        }
        connection = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                if (launched) return;
                client.warmup(0L);
                CustomTabsSession session = client.newSession(null);
                if (session == null) { openInBrowser(url); return; }
                CustomTabColorSchemeParams colours = new CustomTabColorSchemeParams.Builder()
                        .setToolbarColor(BRAND)
                        .setNavigationBarColor(BRAND)
                        .build();
                try {
                    new TrustedWebActivityIntentBuilder(url)
                            .setDefaultColorSchemeParams(colours)
                            .build(session)
                            .launchTrustedWebActivity(LauncherActivity.this);
                    launched = true;
                } catch (RuntimeException e) {
                    openInBrowser(url);
                }
            }

            @Override
            public void onServiceDisconnected(ComponentName name) { }
        };
        boolean bound = CustomTabsClient.bindCustomTabsService(this, browser, connection);
        if (!bound) { connection = null; openInBrowser(url); }
    }

    /** Links into the Control Centre (for example a tender link shared by a colleague) open at that address. */
    private Uri targetUrl(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        String host = getString(R.string.gc_host);
        String base = getString(R.string.gc_base);
        if (data != null && "https".equals(data.getScheme()) && host.equals(data.getHost())
                && data.getPath() != null && data.getPath().startsWith(base)) {
            return data;
        }
        return Uri.parse(getString(R.string.start_url));
    }

    private void openInBrowser(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Please install Google Chrome to use the Green Com app.", Toast.LENGTH_LONG).show();
        }
        launched = true;
        finish();
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (launched) finish();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (connection != null) {
            try { unbindService(connection); } catch (IllegalArgumentException ignored) { }
            connection = null;
        }
    }
}
