package kr.yeolgong.note;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GoogleAuthPlugin.class);   // 앱 전용 구글 로그인
        registerPlugin(AppSharePlugin.class);     // 휴대폰 기본 공유 창
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
