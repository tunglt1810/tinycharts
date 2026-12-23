// A sheet in Vietnamese: its letters are not in Gaegu or Young Serif.
function draw(seed) {
  begin(seed);
  title('sơ đồ', 'Đường đi của đơn hàng');
  subtitle('Khách đặt hàng, kho đóng gói rồi giao');
  status('17:30', 'đã giữ đồ đến sáng thứ hai');
  box(-40, -60, 18, 80, 20, 150, { left: PAL.brick });
  label(72, 400, 'Kho hàng · mở cửa', 'giữ hàng ở kệ số ba', [0, 0, 0]);
  group('data-state="cho"', () => { pill(520, 1180, 'chờ thanh toán'); out.push('<g class="on">'); pill(520, 1180, 'chờ thanh toán', { lit: true }); out.push('</g>'); });
  footnote('Ví dụ minh hoạ: số liệu tự nghĩ ra.');
  finish();
}
function init(ctx) {
  draw(1);
  return { goto(id) { ctx.state(id); }, story: ['cho'] };
}
