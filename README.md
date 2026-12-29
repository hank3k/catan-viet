# CATAN Việt — Khám phá vùng đất mới

Website board game lấy cảm hứng từ CATAN, giao diện hoàn toàn bằng tiếng Việt,
chơi được thật trên trình duyệt: đấu với máy hoặc tạo phòng chơi trực tuyến
cùng bạn bè bằng mã phòng / đường link mời.

## Tính năng

- **Trang chủ tiếng Việt**: chọn tên, hình đại diện, màu quân; tạo phòng,
  tham gia phòng bằng mã, chơi với máy, hướng dẫn luật chơi đầy đủ.
- **Hai bản đồ do người chơi chọn**: bản đồ tiêu chuẩn (19 ô, 3–4 người,
  thắng 10 điểm) hoặc bản đồ mở rộng (đảo chính 30 ô, biển, hai đảo nhỏ có
  ô vàng, thuyền, 3–6 người, thắng 12 điểm). Lựa chọn áp dụng cả khi chơi
  với máy lẫn khi chủ phòng tạo phòng trực tuyến.
- **Chơi với máy**: 3–4 người ở bản tiêu chuẩn, 3–6 người ở bản mở rộng,
  độ khó Dễ / Trung bình / Khó. Tên máy bốc ngẫu nhiên mỗi ván từ bể hơn
  50 tên (cả khi chơi lại và khi chủ phòng thêm máy vào phòng trực tuyến). AI tự đặt nhà,
  tung xúc xắc, xử lý kẻ cướp, xây dựng, mua/chơi thẻ phát triển, giao dịch
  với ngân hàng và với máy khác, phản hồi đề xuất giao dịch của bạn.
  Ván chơi được lưu tự động vào `localStorage`, tải lại trang vẫn chơi tiếp.
- **Chơi trực tuyến**: tạo phòng nhận mã 6 ký tự + link mời `?room=MÃ`,
  sảnh chờ hiển thị người chơi, chủ phòng thêm máy / xóa người / bắt đầu ván.
  Trạng thái đồng bộ qua API + polling, có số phiên bản (version) để tránh
  ghi đè khi hai người hành động cùng lúc. Tải lại trang sẽ tự vào lại phòng.
- **Tạm dừng & lưu ván bằng mã**: chủ phòng (hoặc người chơi với máy) bấm
  "⏸ Tạm dừng" để đóng băng ván cho cả phòng, AI ngừng chơi, nhạc vẫn nghe được.
  Nút "💾 Lưu ván & lấy mã" tạo mã lưu ván gọn (tiền tố `CATAN2.`, khoảng
  1.000–2.300 ký tự nhờ bỏ hình học bàn cờ suy ra được, giữ 30 dòng nhật ký
  gần nhất, nén Brotli rồi mã hóa AES-256-GCM phía máy chủ; mã cũ `CATAN1.`
  vẫn khôi phục được); dán mã vào mục "💾 Khôi phục ván đã lưu" ở trang chủ để
  chơi tiếp sau nhiều ngày, kể cả khi máy chủ khởi động lại. Ván trực tuyến
  khôi phục vào phòng mới ở trạng thái tạm dừng, bạn bè vào bằng link mời và
  nhận lại đúng ghế người chơi thật của mình (ghế máy giữ nguyên là máy).
  Ván chơi với máy vẫn tự lưu `localStorage` như trước.
- **Nhạc nền YouTube**: nút 🎵 Nhạc nền ở góc dưới bên trái, tìm bài hát trực
  tiếp theo tên/ca sĩ (có ảnh bìa, kênh, thời lượng), bấm là phát hoặc thêm
  vào danh sách của bạn; có sẵn vài danh sách gợi ý (quán rượu trung cổ,
  lofi, thiên nhiên, lò sưởi) và vẫn dán được link video / danh sách phát
  YouTube. Tìm kiếm chạy phía máy chủ qua `/api/music/search`, dùng
  `YOUTUBE_API_KEY` nếu có, không có khóa vẫn tìm được. Danh sách tự chọn
  được lưu trên trình duyệt.
- **Xúc xắc giữa màn hình**: mỗi lượt tung, hai viên xúc xắc lớn lăn giữa
  màn hình rồi hiện tổng điểm thật to (ra 7 hiện đỏ kèm kẻ cướp), tự ẩn sau
  khoảng 2 giây và không chặn thao tác. Ngay sau đó hiện thẻ tài nguyên bạn
  nhận được ở lượt tung đó (kèm nhà/thành phố nào sản xuất; người khác chỉ
  hiện tổng số thẻ), và máy chờ hiện xong mới đi bước tiếp theo.
- **Điện thoại xoay ngang**: màn hình trận tự xếp bàn cờ ở giữa chiếm trọn
  chiều cao, danh sách người chơi bên trái và hành động bên phải cuộn riêng,
  thanh trạng thái thu gọn — không phải cuộn cả trang khi chơi.
- **Tài nguyên dưới tên người chơi**: hàng 5 tài nguyên (ảnh 3D + số lượng)
  nằm ngay dưới tên mỗi người chơi, luôn nhìn thấy không cần cuộn trang.
- **Bàn cờ chuẩn Catan**: 19 ô lục giác (4 rừng, 3 đồi, 4 đồng cỏ, 4 cánh đồng,
  3 núi, 1 sa mạc), thẻ số 2–12 (không có 7), hai số 6/8 không bao giờ kề nhau,
  9 cảng (4 cảng 3:1, 5 cảng 2:1 theo tài nguyên), 54 đỉnh, 72 cạnh.
- **Bàn cờ mở rộng**: đảo chính 30 ô đất theo hàng 3-4-5-6-5-4-3 (6 rừng,
  5 đồi, 6 đồng cỏ, 6 cánh đồng, 5 núi, 2 sa mạc), vòng biển 35 ô, hai đảo
  nhỏ tách biệt bởi biển, mỗi đảo 3 ô gồm 1 ô vàng (số 6 và 8) + 2 ô đất,
  11 cảng quanh đảo chính. Thuyền tốn 1 Gỗ + 1 Cừu (tối đa 15), đặt trên cạnh
  chạm biển; cạnh ven biển đặt được cả đường lẫn thuyền. Đường và thuyền
  không nối trực tiếp tại giao điểm trống, chỉ chuyển tiếp qua nhà/thành phố
  của mình; tuyến dài nhất tính cả đường + thuyền. Ô vàng cho nhà 1 lượt và
  thành phố 2 lượt chọn tài nguyên bất kỳ. Ngân hàng 24 thẻ mỗi loại, bộ thẻ
  phát triển 35 lá. Chưa có cướp biển trên biển, di chuyển thuyền đã đặt hay
  giai đoạn xây dựng phụ 5–6 người.
- **Luật đầy đủ**: đầu ván mỗi người tung 2 xúc xắc quyết định lượt (cao nhất
  đặt nhà đầu tiên, thứ tự đi vòng quanh bàn, hòa cao nhất tung lại), đặt nhà
  theo thứ tự rắn, nhà thứ hai nhận tài nguyên,
  luật khoảng cách, sản xuất theo xúc xắc (nhà 1, thành phố 2), ra 7 bỏ thẻ
  + di chuyển kẻ cướp + lấy thẻ ngẫu nhiên, chi phí xây dựng và giới hạn quân
  (15 đường, 5 nhà, 4 thành phố), bộ 25 thẻ phát triển (14 hiệp sĩ, 5 điểm
  chiến thắng, 2 xây đường, 2 năm bội thu, 2 độc quyền), không chơi thẻ vừa mua
  cùng lượt, tối đa 1 thẻ/lượt, giao dịch ngân hàng/cảng 4:1–3:1–2:1,
  giao dịch giữa người chơi, Đường dài nhất / Đội quân lớn nhất, thắng ở 10 điểm.
- **Giao diện trận đấu**: bàn cờ SVG ở giữa (điểm/cạnh hợp lệ được làm sáng,
  nhấn để xây), danh sách người chơi + điểm, kho tài nguyên + thẻ phát triển,
  bảng hành động tự vô hiệu hóa khi không đủ điều kiện, nhật ký trò chơi,
  xúc xắc, hộp thoại bỏ thẻ / giao dịch / chọn đối thủ lấy thẻ / thắng ván.
  Responsive cho máy tính và điện thoại, font Be Vietnam Pro.

## Công nghệ

- Next.js 15 (App Router) + React 19 + TypeScript (strict)
- Tailwind CSS 3
- Vitest cho kiểm thử engine
- Không cần biến môi trường để chạy bản hiện tại

## Cài đặt và chạy

Yêu cầu: Node.js 20+ (đã kiểm thử với Node 24) và npm.

```bash
npm install
npm run dev        # chạy thử tại http://localhost:3000
npm test           # kiểm thử engine + mô phỏng ván AI trọn vẹn
npm run build      # build production
npm run start      # chạy bản production sau khi build
```

## Cấu trúc thư mục

```
app/
  page.tsx               Giao diện: trang chủ, thiết lập, sảnh chờ, trận đấu
  layout.tsx             Font Be Vietnam Pro + metadata tiếng Việt
  globals.css            Tailwind + hiệu ứng
  api/rooms/route.ts     API tạo phòng
  api/rooms/[code]/route.ts  API tham gia / thêm máy / bắt đầu / đồng bộ
components/
  Board.tsx              Bàn cờ SVG (ô, cảng, đường, nhà, kẻ cướp, điểm chọn)
lib/
  game.ts                Engine luật chơi thuần (serializable, không phụ thuộc UI)
  ai.ts                  AI đối thủ (mỗi bước một hành động)
  rooms.ts               Lưu phòng trực tuyến trong bộ nhớ máy chủ
  game.test.ts           Kiểm thử tự động (Vitest)
```

Logic game tách hẳn khỏi giao diện: mọi hành động là hàm thuần nhận
`GameState` và trả về `GameState` mới, ném lỗi tiếng Việt khi nước đi sai luật.

## Biến môi trường

Chạy cục bộ không cần biến môi trường nào. Khi triển khai riêng tư/lâu dài nên đặt:
`GAME_ACCESS_CODE` (mã truy cập, chỉ ai có link kèm mã mới vào chơi) và
`GAME_SAVE_SECRET` (khóa mã hóa mã lưu ván; thiếu biến này máy chủ dùng
`GAME_ACCESS_CODE`, rồi tới khóa phát triển cố định — đổi khóa sẽ làm mã lưu
ván cũ không khôi phục được). File `.env.example` còn liệt kê các biến dành
cho hướng nâng cấp Supabase trong tương lai (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) và
`YOUTUBE_API_KEY` tùy chọn cho tìm nhạc. Không bao giờ commit giá trị thật vào mã nguồn;
hãy đặt chúng trong phần cấu hình môi trường của nền tảng triển khai
(ví dụ Vercel → Settings → Environment Variables).

## Giới hạn hiện tại (đọc kỹ trước khi triển khai công khai)

1. **Phòng trực tuyến lưu trong bộ nhớ máy chủ** (`lib/rooms.ts`): phòng mất
   khi máy chủ khởi động lại, và không chia sẻ giữa nhiều instance/serverless
   function. Trên Vercel, các request có thể rơi vào instance khác nhau khiến
   phòng "không tìm thấy". Để chơi ổn định lâu dài cần chuyển sang kho lưu trữ
   bền vững như Supabase (bảng `rooms` chứa JSON trạng thái + version, dùng
   Realtime hoặc polling như hiện tại). Kiến trúc hiện tại đã tách sẵn lớp
   `lib/rooms.ts` để thay thế.
2. **Chưa xác thực từng nước đi ở phía máy chủ**: máy chủ kiểm tra tư cách
   thành viên phòng và version, nhưng tin tưởng trạng thái client gửi lên.
   Người chơi rành kỹ thuật có thể gian lận. Muốn chống gian lận cần chuyển
   việc áp dụng hành động sang API (client gửi hành động, máy chủ chạy
   `lib/game.ts` rồi lưu kết quả) — engine đã viết thuần nên việc này khả thi.
3. Chưa có tài khoản/đăng nhập; danh tính trong phòng lưu ở trình duyệt.
   Người chơi thoát giữa ván trực tuyến: ván chờ họ quay lại (tải lại trang
   sẽ tự vào lại); chưa có cơ chế máy thay thế tự động.
4. Đồng bộ bằng polling 1,5 giây nên có độ trễ nhỏ; chưa dùng WebSocket.

## Luật chơi tóm tắt

- Mục tiêu: đạt **10 điểm** (bản tiêu chuẩn) hoặc **12 điểm** (bản mở rộng)
  trong lượt của mình (nhà 1, thành phố 2,
  Đường dài nhất 2, Đội quân lớn nhất 2, thẻ Điểm chiến thắng 1).
- Đặt nhà ban đầu theo thứ tự rắn; nhà thứ hai nhận tài nguyên từ ô kề.
- Mỗi lượt: tung 2 xúc xắc → thu hoạch → giao dịch/xây dựng/mua thẻ → kết thúc lượt.
- Ra 7: người có trên 7 thẻ bỏ một nửa (làm tròn xuống), di chuyển kẻ cướp
  và lấy ngẫu nhiên 1 thẻ từ đối thủ kề ô.
- Chi phí: Đường 1 Gỗ + 1 Gạch · Thuyền (bản mở rộng) 1 Gỗ + 1 Cừu ·
  Nhà 1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa mì ·
  Thành phố 2 Lúa mì + 3 Quặng · Thẻ phát triển 1 Cừu + 1 Lúa mì + 1 Quặng.
- Giao dịch ngân hàng 4:1, tại cảng 3:1 hoặc 2:1; hoặc trao đổi với người chơi khác.

Hướng dẫn đầy đủ nằm trong nút **Hướng dẫn luật chơi** ngay trên website.
