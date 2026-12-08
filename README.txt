P2P LENDING ARENA - ĐẤU TRƯỜNG TRẮC NGHIỆM CẢ LỚP
=================================================

CÁCH CHƠI
---------
- Mỗi câu có 20 giây để trả lời. Trả lời càng nhanh càng được nhiều điểm, và trả lời đúng liên tiếp sẽ được cộng thêm điểm chuỗi.
- Hết giờ thì công bố đáp án. Ai trả lời đúng có 12 giây để TUNG CHIÊU:
    🗡️ Giật điểm : cướp 15% điểm của 1 người (ít nhất 200đ)
    🛡️ Khiên     : chặn đòn tấn công tiếp theo nhắm vào mình
    🌀 Làm nhiễu : khoá đáp án của 1 người trong 5 giây đầu câu sau
- Mỗi người còn có 1 lần 50:50 và 1 lần x2 điểm cho cả trận.

CHƠI ONLINE CẢ LỚP (cần Internet)
---------------------------------
1. Đưa game lên mạng (chỉ làm 1 lần):
   - Vào https://app.netlify.com/drop
   - Kéo thả CẢ THƯ MỤC này vào trang. Sau khoảng 10 giây sẽ có link dạng https://xxx.netlify.app
2. Giáo viên / người chiếu màn hình mở: https://xxx.netlify.app/host.html
   -> Màn hình sẽ hiện MÃ PHÒNG và mã QR.
3. Học sinh dùng điện thoại quét QR, hoặc vào https://xxx.netlify.app rồi chọn "Vào Phòng" và nhập mã.
4. Khi đủ người, bấm "Bắt Đầu". Sau mỗi câu, bấm "Câu tiếp theo" (hoặc nhấn Enter/Space).

LƯU Ý QUAN TRỌNG
- Máy chủ phòng (host.html) chính là "server" của trận đấu: KHÔNG đóng tab, không tải lại trang
  và không để máy ngủ trong lúc chơi. Nếu tải lại thì phòng mất và phải tạo phòng mới.
- Học sinh lỡ thoát hoặc mất mạng thì chỉ cần mở lại link: game tự vào lại phòng và giữ nguyên điểm.
- Nên thử trước với 2-3 điện thoại. Nếu có máy không vào được (một số mạng trường hoặc 4G chặn
  kết nối trực tiếp), thử cho máy đó dùng chung Wi-Fi với máy chủ phòng.
- Kết nối dùng PeerJS (WebRTC): các máy nói chuyện trực tiếp với máy chủ phòng, không cần tài khoản hay server riêng.

CHƠI MỘT MÌNH (Luyện tập)
-------------------------
Mở index.html và chọn "Luyện Tập" để đấu với 3 bot. Chế độ này không cần mạng.

CÁC FILE
--------
index.html            : trang chính
host.html, host.js    : màn hình chủ phòng (máy chiếu)
play.html, play.js    : màn hình học sinh (điện thoại)
practice.html/.js     : chế độ luyện tập với bot
questions.js          : bộ câu hỏi (muốn đổi câu hỏi thì sửa file này)
common.js, style.css  : phần dùng chung
