package com.example.a12th

import android.os.Bundle
import android.widget.CheckBox
import android.widget.CompoundButton
import android.widget.ImageView
import android.widget.Toast
import android.widget.ToggleButton
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : AppCompatActivity() {
    // 1. 변수 선언
    lateinit var checkBox: CheckBox            // 고양이 체크박스
    lateinit var imgBg: ImageView              // 배경 (방)
    lateinit var imgLight1: ImageView          // 조명 1~3
    lateinit var imgLight2: ImageView
    lateinit var imgLight3: ImageView
    lateinit var toggleButton: ToggleButton    // 벽면 on/off 스위치

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContentView(R.layout.activity_main)

        // 2. 위젯 id 가져오기
        checkBox = findViewById(R.id.checkBox)
        imgBg = findViewById(R.id.imgBg)
        imgLight1 = findViewById(R.id.imgLight1)
        imgLight2 = findViewById(R.id.imgLight2)
        imgLight3 = findViewById(R.id.imgLight3)
        toggleButton = findViewById(R.id.toggleButton)

        // 3. 체크박스 이벤트 처리: 체크 → "체크", 해제 → "해제" 토스트
        val catListener = CompoundButton.OnCheckedChangeListener { _, isChecked ->
            val state = if (isChecked) "체크" else "해제"
            Toast.makeText(this, "고양이를 ${state}했습니다", Toast.LENGTH_SHORT).show()
        }
        checkBox.setOnCheckedChangeListener(catListener)    // 컴파운드 버튼의 체크 상태 변화 리스너 설정

        // 4. 토글버튼 이벤트 처리: ON → 밝은 방/켜진 조명, OFF → 어두운 방/꺼진 조명
        val listener = CompoundButton.OnCheckedChangeListener { _, isChecked ->
            toggleButton.setBackgroundResource(if (isChecked) R.drawable.on else R.drawable.off)
            imgBg.setImageResource(if (isChecked) R.drawable.bg2 else R.drawable.bg1)
            imgLight1.setImageResource(if (isChecked) R.drawable.light21 else R.drawable.light11)
            imgLight2.setImageResource(if (isChecked) R.drawable.light22 else R.drawable.light12)
            imgLight3.setImageResource(if (isChecked) R.drawable.light23 else R.drawable.light13)
        }
        toggleButton.setOnCheckedChangeListener(listener)    // 컴파운드 버튼의 체크 상태 변화 리스너 설정

        // 상태바/내비게이션바에 화면이 가려지지 않도록 여백 설정
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main)) { v, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }
    }
}
