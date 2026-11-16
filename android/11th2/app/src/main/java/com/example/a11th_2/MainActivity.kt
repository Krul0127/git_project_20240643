package com.example.a11th_2

import android.os.Bundle
import android.view.View
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    lateinit var imgSnail: ImageView                 // 2. 변수 선언 (달팽이)
    lateinit var imgSnailShell: ImageView            // 달팽이 위에 올라갈 등껍질
    lateinit var btObj1: ImageButton              // 등껍질 버튼 1~4
    lateinit var btObj2: ImageButton
    lateinit var btObj3: ImageButton
    lateinit var btObj4: ImageButton

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        imgSnail = findViewById(R.id.imgSnail)       // 3. 위젯 id 가져오기
        imgSnailShell = findViewById(R.id.imgSnailShell)
        btObj1 = findViewById(R.id.button1)
        btObj2 = findViewById(R.id.button2)
        btObj3 = findViewById(R.id.button3)
        btObj4 = findViewById(R.id.button4)

        // 4. 이벤트 처리하기 (익명 클래스 + 리스너)
        btObj1.setOnClickListener(object : View.OnClickListener {
            override fun onClick(v: View) {
                imgSnailShell.visibility = View.VISIBLE              // 이미지뷰 보이기
                imgSnailShell.setImageResource(R.drawable.answer1)   // 이미지 리소스 변경
                Toast.makeText(this@MainActivity, "틀렸어요", Toast.LENGTH_SHORT).show()
            }
        })
        btObj2.setOnClickListener(object : View.OnClickListener {
            override fun onClick(v: View) {
                imgSnailShell.visibility = View.VISIBLE
                imgSnailShell.setImageResource(R.drawable.answer2)
                Toast.makeText(this@MainActivity, "정답!", Toast.LENGTH_SHORT).show()
            }
        })
        btObj3.setOnClickListener(object : View.OnClickListener {
            override fun onClick(v: View) {
                imgSnailShell.visibility = View.VISIBLE
                imgSnailShell.setImageResource(R.drawable.answer3)
                Toast.makeText(this@MainActivity, "틀렸어요", Toast.LENGTH_SHORT).show()
            }
        })
        btObj4.setOnClickListener(object : View.OnClickListener {
            override fun onClick(v: View) {
                imgSnailShell.visibility = View.VISIBLE
                imgSnailShell.setImageResource(R.drawable.answer4)
                Toast.makeText(this@MainActivity, "틀렸어요", Toast.LENGTH_SHORT).show()
            }
        })
    }
}
