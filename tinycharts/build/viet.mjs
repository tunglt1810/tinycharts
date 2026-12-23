// The words that the page puts round a sheet in Vietnamese: the shell, the
// "now" tag, and the lines that check-lib.mjs writes for the logic panel.
const WORDS = [
  ['<html lang="en">', '<html lang="vi">'],
  ['All charts', 'Tất cả biểu đồ'], ['Previous chart', 'Biểu đồ trước'], ['Next chart', 'Biểu đồ sau'],
  ['>Try it<', '>Bấm thử<'], ['▶ Play all', '▶ Chạy hết'], ['↺ Reset', '↺ Làm lại'], ['▶ Replay the log', '▶ Phát lại log'], ["'not in the map'", "'không có trong bảng'"], ['The log went on from', 'Log đi tiếp từ'],
  ['▶ What if:', '▶ Nếu thì:'], ["'half are done in'", "'một nửa xong trong'"], ["'nine of ten are done in'", "'chín phần mười xong trong'"], [': busy, mean wait', ': bận, chờ trung bình'], [': waiting now', ': đang chờ'], ['} waiting`', '} đang chờ`'], ['time in the model', 'thời gian trong mô hình'],
  ['The longest queue is at', 'Hàng chờ dài nhất ở'], ['No step has a long queue.', 'Không bước nào phải chờ lâu.'], ["'cases', title", "'lượt', title"], [')} days`', ')} ngày`'], [')} min`', ')} phút`'], ["'< 1 min'", "'< 1 phút'"], [')} h`', ')} giờ`'],
  ['goes to ${label(real.at)}, not to', 'dẫn tới ${label(real.at)}, không phải'], ['is not allowed at', 'không được phép ở'],
  ['"Zoom out"', '"Thu nhỏ"'], ['"Zoom in"', '"Phóng to"'], ['>Fit<', '>Vừa khung<'], ['>Full screen<', '>Toàn màn hình<'],
  ['Show the logic', 'Xem logic'], ['Hide the logic', 'Ẩn logic'], ['>The logic<', '>Logic<'], ['"Close"', '"Đóng"'],
  ['Each rule below holds on every path through a small model of this drawing. The line under it says how it would break.', 'Mỗi luật dưới đây đúng trên mọi đường đi của một mô hình nhỏ của hình này. Dòng bên dưới cho biết khi nào luật sẽ hỏng.'],
  ["'breaks: '", "'thử phá: '"], ["_NOW = 'now'", "_NOW = 'lúc này'"],
  ['Every step can happen, and none is a dead end', 'Bước nào cũng xảy ra được, và không có ngõ cụt'],
  [/Each of the (\d+) states is reached from the start, every step can fire, and no state leaves you stuck\./g, 'Cả $1 trạng thái đều đến được từ đầu, bước nào cũng chạy được, và không trạng thái nào bị kẹt.'],
  ['Holds on every path.', 'Đúng trên mọi đường đi.'],
  [/Take away the (.+?) guard and it breaks in (\d+) steps?: /g, 'Bỏ điều kiện $1 thì hỏng sau $2 bước: '],
  [/Every reachable state checked \((\d+) states, (\d+) with their data, (\d+) steps?\)\. All (\d+) rules hold\./g, 'Đã thử mọi trạng thái đến được ($1 trạng thái, $2 khi tính cả dữ liệu, $3 bước). Cả $4 luật đều đúng.'],
];
export const inViet = src => WORDS.reduce((s, [en, vi]) => s.replaceAll(en, vi), src);
