package com.tonplaygram.messenger;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.os.Handler;
import android.os.Looper;
import com.google.firebase.messaging.FirebaseMessaging;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "MessengerPushJournal")
public class MessengerPushJournalPlugin extends Plugin {
    private static final String ALIAS = "tonplaygram-messenger-push-journal-v1";
    private static final String RECORD = "encrypted_lease";
    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("messenger_push_journal", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        if (keys.containsAlias(ALIAS)) return (SecretKey) keys.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    @PluginMethod public synchronized void read(PluginCall call) {
        try {
            String stored = prefs().getString(RECORD, null);
            if (stored == null) { call.resolve(new JSObject()); return; }
            byte[] bytes = Base64.decode(stored, Base64.NO_WRAP);
            if (bytes.length < 29 || bytes.length > 8220) throw new IllegalStateException();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Arrays.copyOfRange(bytes, 0, 12)));
            byte[] plaintext = cipher.doFinal(bytes, 12, bytes.length - 12);
            JSObject result = new JSObject();
            result.put("record", new JSObject(new String(plaintext, StandardCharsets.UTF_8)));
            call.resolve(result);
        } catch (Exception unavailable) { call.reject("messenger_push_journal_unavailable"); }
    }

    @PluginMethod public synchronized void write(PluginCall call) {
        try {
            JSObject input = call.getObject("record");
            if (input == null) { call.reject("messenger_push_journal_invalid"); return; }
            // Keep only the coordinator's lease fields. Never persist OAuth or
            // Telegram credentials even if another caller attaches them.
            JSObject record = new JSObject();
            for (String field : new String[]{"phase", "accountId", "registrationId", "token"}) {
                String value = input.getString(field);
                if (value == null || value.isEmpty()) { call.reject("messenger_push_journal_invalid"); return; }
                record.put(field, value);
            }
            byte[] plaintext = record.toString().getBytes(StandardCharsets.UTF_8);
            if (plaintext.length > 8192) { call.reject("messenger_push_journal_invalid"); return; }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = cipher.getIV();
            if (iv.length != 12) throw new IllegalStateException();
            byte[] encrypted = cipher.doFinal(plaintext);
            byte[] output = Arrays.copyOf(iv, iv.length + encrypted.length);
            System.arraycopy(encrypted, 0, output, iv.length, encrypted.length);
            if (!prefs().edit().putString(RECORD, Base64.encodeToString(output, Base64.NO_WRAP)).commit()) {
                throw new IllegalStateException();
            }
            call.resolve();
        } catch (Exception unavailable) { call.reject("messenger_push_journal_unavailable"); }
    }

    @PluginMethod public void invalidateToken(PluginCall call) {
        // Capacitor Push Notifications 6.0.5 resolves unregister() before
        // Firebase finishes deleteToken. Wait for actual confirmation instead.
        AtomicBoolean done = new AtomicBoolean(false);
        Handler handler = new Handler(Looper.getMainLooper());
        Runnable timeout = () -> {
            if (done.compareAndSet(false, true)) call.reject("messenger_token_cleanup_timeout");
        };
        handler.postDelayed(timeout, 8000);
        try {
            FirebaseMessaging firebase = FirebaseMessaging.getInstance();
            firebase.setAutoInitEnabled(false);
            firebase.deleteToken().addOnCompleteListener(task -> {
                handler.removeCallbacks(timeout);
                if (!done.compareAndSet(false, true)) return;
                if (task.isSuccessful()) call.resolve();
                else call.reject("messenger_token_cleanup_failed");
            });
        } catch (Exception unavailable) {
            handler.removeCallbacks(timeout);
            if (done.compareAndSet(false, true)) call.reject("messenger_token_cleanup_failed");
        }
    }

    @PluginMethod public synchronized void clear(PluginCall call) {
        if (!prefs().edit().remove(RECORD).commit()) { call.reject("messenger_push_journal_unavailable"); return; }
        call.resolve();
    }
}
