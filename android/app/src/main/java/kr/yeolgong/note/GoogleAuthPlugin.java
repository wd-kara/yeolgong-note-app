package kr.yeolgong.note;

import android.accounts.Account;
import android.app.Activity;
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
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.RevokeAccessRequest;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;
import java.util.List;

/**
 * 구글 로그인 (안드로이드 기본 계정 사용)
 * - 권한: drive.file (열공노트가 만든 파일만 접근) + email
 * - authorize({interactive}) → { accessToken }   (이미 허용했으면 화면 없이 새 토큰을 바로 돌려줌)
 * - signOut({email}) → 권한 해제 (다른 계정으로 바꿀 때)
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private static final List<Scope> SCOPES = Arrays.asList(
        new Scope("https://www.googleapis.com/auth/drive.file"),
        new Scope("email")
    );
    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;

    @Override
    public void load() {
        launcher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), res -> {
            PluginCall call = pending;
            pending = null;
            if (call == null) return;
            if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null) {
                call.reject("로그인을 취소했어요", "CANCELED");
                return;
            }
            try {
                resolve(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData()));
            } catch (ApiException e) {
                call.reject("구글 로그인 실패 (" + e.getStatusCode() + ")", String.valueOf(e.getStatusCode()));
            }
        });
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        final boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", true));
        AuthorizationRequest req = AuthorizationRequest.builder().setRequestedScopes(SCOPES).build();
        Identity.getAuthorizationClient(getActivity()).authorize(req)
            .addOnSuccessListener(r -> {
                if (!r.hasResolution()) { resolve(call, r); return; }
                if (!interactive || r.getPendingIntent() == null) { call.reject("구글 로그인이 필요해요", "NEED_LOGIN"); return; }
                if (pending != null) pending.reject("다시 시도해 주세요", "BUSY");
                pending = call;
                try {
                    launcher.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                } catch (Exception e) {
                    pending = null;
                    call.reject("로그인 화면을 열지 못했어요: " + e.getMessage(), "LAUNCH");
                }
            })
            .addOnFailureListener(e -> call.reject("구글 로그인 실패: " + e.getMessage(),
                e instanceof ApiException ? String.valueOf(((ApiException) e).getStatusCode()) : "ERROR"));
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        String email = call.getString("email", "");
        if (email == null || email.isEmpty()) { call.resolve(); return; }
        RevokeAccessRequest req = RevokeAccessRequest.builder()
            .setAccount(new Account(email, "com.google"))
            .setScopes(SCOPES)
            .build();
        Identity.getAuthorizationClient(getActivity()).revokeAccess(req)
            .addOnSuccessListener(v -> call.resolve())
            .addOnFailureListener(e -> call.resolve()); // 해제 실패해도 앱에서는 로그아웃 처리
    }

    private void resolve(PluginCall call, AuthorizationResult r) {
        if (r.getAccessToken() == null) { call.reject("구글 로그인 토큰을 받지 못했어요", "NO_TOKEN"); return; }
        JSObject o = new JSObject();
        o.put("accessToken", r.getAccessToken());
        o.put("grantedScopes", new JSArray(r.getGrantedScopes()));
        call.resolve(o);
    }
}
