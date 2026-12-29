// Tên người chơi máy: bốc ngẫu nhiên mỗi ván để không ván nào cũng gặp
// đúng một cặp An/Bình. Tên không kèm tiền tố "Máy" vì giao diện đã ghi
// rõ "(máy)" cạnh tên.
export const BOT_NAME_POOL = [
  "An", "Bình", "Chi", "Dũng", "Hà", "Cường", "Dung", "Đức", "Giang", "Hạnh",
  "Hùng", "Khánh", "Lan", "Linh", "Long", "Mai", "Minh", "Nam", "Ngọc", "Phong",
  "Phương", "Quang", "Sơn", "Tâm", "Thảo", "Thắng", "Trang", "Tuấn", "Tuyết", "Vinh",
  "Vy", "Xuân", "Yến", "Bảo", "Châu", "Đạt", "Hân", "Kiên", "Loan", "Nghĩa",
  "Oanh", "Phúc", "Quân", "Sang", "Tiên", "Trọng", "Uyên", "Việt",
  "Tèo", "Tý", "Bống", "Mít", "Xoài", "Dừa", "Ớt", "Tiêu", "Cá Mập", "Bá Đạo",
];

/** Bốc `count` tên máy khác nhau, tránh tên đã có trong phòng/ván. */
export function randomBotNames(
  count: number,
  usedNames: string[] = [],
  rng: () => number = Math.random,
): string[] {
  const used = new Set(usedNames.map((n) => n.trim().toLowerCase()));
  const pool = BOT_NAME_POOL.filter((n) => !used.has(n.toLowerCase()));
  // Xáo trộn Fisher–Yates bằng rng truyền vào (kiểm thử dùng hạt giống cố định).
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const names = pool.slice(0, count);
  // Hết tên trong bể (không xảy ra với tối đa 5 máy) thì đánh số dự phòng.
  while (names.length < count) names.push(`Máy ${names.length + 1}`);
  return names;
}
