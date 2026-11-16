package com.example.a11th

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.ImageView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    lateinit var btnClick: Button                    // 2. 변수 선언
    lateinit var imgDog: ImageView
    lateinit var imgCat: ImageView
    var clicked = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        btnClick = findViewById(R.id.btnClick)       // 3. 위젯 id 가져오기
        imgDog = findViewById(R.id.imgDog)
        imgCat = findViewById(R.id.imgCat)
    }

    fun onButtonClick(view: View) {                  // 4. 이벤트 처리하기
        clicked = !clicked
        btnClick.text = if (clicked) "버튼 클릭 이벤트" else "버튼"                      // 텍스트 변경
        btnClick.setBackgroundColor(if (clicked) Color.BLUE else Color.RED)          // 컬러 변경
        imgDog.visibility = if (clicked) View.VISIBLE else View.GONE                 // 이미지 출력
        imgCat.visibility = if (clicked) View.VISIBLE else View.GONE
    }
}
