package kr.yeolgong.note;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 휴대폰 기본 공유 창 ('텍스트 공유')
 * - share({text, title}) → 카톡 채팅방 바로가기(나와의 채팅·최근 대화) + 앱 목록(카카오톡·메시지…)이 뜨는 안드로이드 공유 창
 * - 고른 채팅방이나 앱으로 바로 넘어가요.
 */
@CapacitorPlugin(name = "AppShare")
public class AppSharePlugin extends Plugin {
    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        Intent chooser = Intent.createChooser(send, call.getString("title", "공유"));
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        JSObject r = new JSObject();
        try { getActivity().startActivity(chooser); r.put("ok", true); }
        catch (Exception e) { r.put("ok", false); }
        call.resolve(r);
    }
}
