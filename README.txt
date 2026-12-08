P2P LENDING ARENA - ĐẤU TRƯỜNG TRẮC NGHIỆM CẢ LỚP
=================================================

CÁCH CHƠI
---------
- Mỗi người tự làm theo tốc độ của mình, không phải chờ ai. Mỗi câu có 20 giây.
  Trả lời xong là biết đúng/sai ngay rồi bấm qua câu tiếp.
- Trả lời càng nhanh càng được nhiều điểm, và trả lời đúng liên tiếp sẽ được cộng thêm điểm chuỗi.
- Trả lời ĐÚNG thì được tung 1 chiêu trước khi qua câu tiếp:
    🗡️ Giật điểm : cướp 15% điểm của 1 người (ít nhất 200đ). Người đã về đích vẫn bị giật được!
    🛡️ Khiên     : chặn đòn tấn công tiếp theo nhắm vào mình
    🌀 Làm nhiễu : khoá đáp án của 1 người trong 10 giây (bị nhiều người nhiễu cùng lúc cũng chỉ khoá 10 giây). Nếu người đó đang làm câu thì bị khoá NGAY,
                   còn nếu đang ở màn kết quả thì bị khoá ở câu tới.
- Màn hình chủ phòng hiện TOP 10 trực tiếp: ai đang ở câu mấy, ai có khiên, ai đang bị nhiễu,
  và diễn biến giật điểm. Khi tất cả làm xong thì tự trao giải; giáo viên cũng có thể bấm
  "Kết thúc & trao giải" bất cứ lúc nào.

CHƠI ONLINE CẢ LỚP (cần Internet)
---------------------------------
1. Đưa game lên mạng (chỉ làm 1 lần):
   - Vào https://app.netlify.com/drop
   - Kéo thả CẢ THƯ MỤC này vào trang. Sau khoảng 10 giây sẽ có link dạng https://xxx.netlify.app
2. Giáo viên / người chiếu màn hình mở: https://xxx.netlify.app/host.html
   -> Màn hình sẽ hiện MÃ PHÒNG và mã QR. Đủ người thì bấm "Bắt Đầu", sau đó màn hình chuyển sang bảng xếp hạng trực tiếp.
3. Học sinh dùng điện thoại quét QR, hoặc vào https://xxx.netlify.app rồi chọn "Vào Phòng" và nhập mã.

LƯU Ý QUAN TRỌNG
- Máy chủ phòng (host.html) chính là "server" của trận đấu: KHÔNG đóng tab, không tải lại trang
  và không để máy ngủ trong lúc chơi. Nếu tải lại thì phòng mất và phải tạo phòng mới.
- Học sinh lỡ thoát hoặc mất mạng thì chỉ cần mở lại link: game tự vào lại phòng và giữ nguyên điểm.
- Lớp đông (tới 60 người): máy chủ phòng nên dùng mạng ổn định (cắm dây hoặc Wi-Fi tốt).
  Mỗi học sinh vẫn xem được hạng của mình trên điện thoại.
- Nên thử trước với 2-3 điện thoại. Nếu có máy không vào được (một số mạng trường hoặc 4G chặn
  kết nối trực tiếp), thử cho máy đó dùng chung Wi-Fi với máy chủ phòng.
- Kết nối dùng PeerJS (WebRTC): các máy nói chuyện trực tiếp với máy chủ phòng, không cần tài khoản hay server riêng.

CHƠI MỘT MÌNH (Luyện tập)
-------------------------
Mở index.html và chọn "Luyện Tập" để đấu với 3 bot. Chế độ này không cần mạng.

CÁC FILE
--------
index.html            : trang chính
host.html, host.js    : màn hình chủ phòng (máy chiếu): phòng chờ + bảng xếp hạng trực tiếp
play.html, play.js    : màn hình học sinh (điện thoại)
practice.html/.js     : chế độ luyện tập với bot
questions.js          : bộ câu hỏi (muốn đổi câu hỏi thì sửa file này)
common.js, style.css  : phần dùng chung
