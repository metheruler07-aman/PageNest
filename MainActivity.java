package com.pagenest.reader;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import com.getcapacitor.BridgeActivity;
import java.io.*;

public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle state) { super.onCreate(state); if (state == null) receive(getIntent()); }
  @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); receive(intent); }

  private void receive(Intent intent) {
    if (intent == null) return;
    Uri uri = Intent.ACTION_SEND.equals(intent.getAction()) ? (Uri) intent.getParcelableExtra(Intent.EXTRA_STREAM)
      : Intent.ACTION_VIEW.equals(intent.getAction()) ? intent.getData() : null;
    if (uri == null || !"content".equals(uri.getScheme())) return;
    try {
      String name = "file";
      try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
        if (c != null && c.moveToFirst()) {
          int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
          if (i >= 0 && c.getString(i) != null) name = c.getString(i).replaceAll("[^\\p{L}\\p{M}\\p{N}._-]", "_");
        }
      }
      String type = getContentResolver().getType(uri);
      if (!name.contains(".") && type != null) name += type.contains("pdf") ? ".pdf" : type.contains("word") ? ".docx" : ".jpg";
      File dir = new File(getCacheDir(), "incoming");
      dir.mkdirs();
      File part = new File(dir, name + ".part");
      try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(part)) {
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
      }
      part.renameTo(new File(dir, name));
      if (getBridge() != null) getBridge().eval("window.checkIncoming&&checkIncoming()", null);
    } catch (Exception e) { android.util.Log.e("PageNest", "open failed", e); }
  }
}
