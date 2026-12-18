package kr.yeolgong.note;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 카카오톡으로 바로 공유
 * - share({text}) → 카카오톡의 '공유하기'(친구·채팅방 목록)를 바로 열어요. 보내면 그 채팅방으로 들어가요.
 * - 카카오톡이 없으면 { ok:false } (앱은 기본 공유 창으로 넘어가요)
 * - 카카오 개발자 등록 없이 안드로이드 기본 공유(ACTION_SEND)를 카카오톡에만 보내는 방식
 */
@CapacitorPlugin(name = "KakaoShare")
public class KakaoSharePlugin extends Plugin {
    private static final String KAKAO = "com.kakao.talk";

    @PluginMethod
    public void share(PluginCall call) {
        JSObject r = new JSObject();
        String text = call.getString("text", "");
        try {
            getContext().getPackageManager().getPackageInfo(KAKAO, 0);
        } catch (PackageManager.NameNotFoundException e) {
            r.put("ok", false); r.put("reason", "not_installed"); call.resolve(r); return;
        }
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_TEXT, text);
        i.setPackage(KAKAO);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getActivity().startActivity(i);
            r.put("ok", true);
        } catch (ActivityNotFoundException e) {
            r.put("ok", false); r.put("reason", "no_activity");
        }
        call.resolve(r);
    }
}
