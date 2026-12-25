import type { CardConfig } from '../types';

export const CHANCE_CARDS: readonly CardConfig[] = [
  {
    id: 'ch_go',
    deck: 'chance',
    text: {
      vi: 'Tiến thẳng tới ô Xuất Phát (GO). Nhận $200.',
      en: 'Advance to GO. Collect $200.',
    },
    effect: { type: 'moveTo', tileIndex: 0, collectGo: true },
  },
  {
    id: 'ch_top_street',
    deck: 'chance',
    text: {
      vi: 'Tiến tới ô bất động sản đắt giá nhất (ô 39).',
      en: 'Advance to the Boardwalk / Top Landmark (tile 39).',
    },
    effect: { type: 'moveTo', tileIndex: 39, collectGo: true },
  },
  {
    id: 'ch_red_3',
    deck: 'chance',
    text: {
      vi: 'Tiến tới ô 24. Nếu qua Xuất Phát, nhận $200.',
      en: 'Advance to tile 24. If you pass GO, collect $200.',
    },
    effect: { type: 'moveTo', tileIndex: 24, collectGo: true },
  },
  {
    id: 'ch_pink_1',
    deck: 'chance',
    text: {
      vi: 'Tiến tới ô 11. Nếu qua Xuất Phát, nhận $200.',
      en: 'Advance to tile 11. If you pass GO, collect $200.',
    },
    effect: { type: 'moveTo', tileIndex: 11, collectGo: true },
  },
  {
    id: 'ch_nearest_station_1',
    deck: 'chance',
    text: {
      vi: 'Tiến tới Nhà Ga / Cảng gần nhất. Nếu đã có chủ, trả gấp đôi tiền thuê.',
      en: 'Advance to the nearest Station. If owned, pay owner twice the rental.',
    },
    effect: { type: 'moveNearest', targetKind: 'station' },
  },
  {
    id: 'ch_nearest_station_2',
    deck: 'chance',
    text: {
      vi: 'Chuyến tàu tốc hành! Tiến tới Nhà Ga gần nhất (thuê x2 nếu có chủ).',
      en: 'Express ride! Advance to the nearest Station (pay 2x rent if owned).',
    },
    effect: { type: 'moveNearest', targetKind: 'station' },
  },
  {
    id: 'ch_nearest_utility',
    deck: 'chance',
    text: {
      vi: 'Tiến tới Công ty Tiện ích gần nhất. Nếu đã có chủ, trả 10x tổng xúc xắc.',
      en: 'Advance to the nearest Utility. If owned, pay 10x dice roll.',
    },
    effect: { type: 'moveNearest', targetKind: 'utility' },
  },
  {
    id: 'ch_dividend',
    deck: 'chance',
    text: {
      vi: 'Ngân hàng trả cổ tức cho bạn $50.',
      en: 'Bank pays you dividend of $50.',
    },
    effect: { type: 'cashDelta', amount: 50 },
  },
  {
    id: 'ch_jail_free',
    deck: 'chance',
    text: {
      vi: 'Thẻ Miễn Phí Ra Tù. Giữ lại để dùng khi cần.',
      en: 'Get Out of Jail Free. Keep until needed.',
    },
    effect: { type: 'getOutOfJailFree' },
  },
  {
    id: 'ch_back_3',
    deck: 'chance',
    text: {
      vi: 'Lùi lại 3 bước.',
      en: 'Go back 3 spaces.',
    },
    effect: { type: 'moveRelative', delta: -3 },
  },
  {
    id: 'ch_go_jail',
    deck: 'chance',
    text: {
      vi: 'Đi thẳng vào Tù! Không qua Xuất Phát, không nhận $200.',
      en: 'Go directly to Jail! Do not pass GO, do not collect $200.',
    },
    effect: { type: 'goToJail' },
  },
  {
    id: 'ch_repairs',
    deck: 'chance',
    text: {
      vi: 'Bảo trì tổng thể: trả $25 mỗi Nhà và $100 mỗi Khách sạn.',
      en: 'Make general repairs: pay $25 per House and $100 per Hotel.',
    },
    effect: { type: 'repairs', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch_speeding',
    deck: 'chance',
    text: {
      vi: 'Phạt chạy quá tốc độ: nộp $15.',
      en: 'Speeding fine: pay $15.',
    },
    effect: { type: 'cashDelta', amount: -15 },
  },
  {
    id: 'ch_station_1',
    deck: 'chance',
    text: {
      vi: 'Du lịch tới Nhà Ga đầu tiên (ô 5). Nếu qua GO, nhận $200.',
      en: 'Take a trip to Station 1 (tile 5). Collect $200 if you pass GO.',
    },
    effect: { type: 'moveTo', tileIndex: 5, collectGo: true },
  },
  {
    id: 'ch_chairman',
    deck: 'chance',
    text: {
      vi: 'Bạn được bầu làm Chủ tịch Hội đồng: trả mỗi người chơi khác $50.',
      en: 'Elected Chairman of the Board: pay each other player $50.',
    },
    effect: { type: 'payEach', amount: 50 },
  },
  {
    id: 'ch_loan_matures',
    deck: 'chance',
    text: {
      vi: 'Quỹ đầu tư đáo hạn: nhận $150.',
      en: 'Building loan matures: collect $150.',
    },
    effect: { type: 'cashDelta', amount: 150 },
  },
];

export const CHEST_CARDS: readonly CardConfig[] = [
  {
    id: 'cc_go',
    deck: 'chest',
    text: {
      vi: 'Tiến thẳng tới Xuất Phát (GO). Nhận $200.',
      en: 'Advance to GO. Collect $200.',
    },
    effect: { type: 'moveTo', tileIndex: 0, collectGo: true },
  },
  {
    id: 'cc_bank_error',
    deck: 'chest',
    text: {
      vi: 'Ngân hàng nhầm lẫn có lợi cho bạn: nhận $200.',
      en: 'Bank error in your favor: collect $200.',
    },
    effect: { type: 'cashDelta', amount: 200 },
  },
  {
    id: 'cc_doctor',
    deck: 'chest',
    text: {
      vi: 'Phí khám sức khoẻ: trả $50.',
      en: 'Doctor’s fee: pay $50.',
    },
    effect: { type: 'cashDelta', amount: -50 },
  },
  {
    id: 'cc_stock',
    deck: 'chest',
    text: {
      vi: 'Bán cổ phiếu thu lời: nhận $50.',
      en: 'From sale of stock you get $50.',
    },
    effect: { type: 'cashDelta', amount: 50 },
  },
  {
    id: 'cc_jail_free',
    deck: 'chest',
    text: {
      vi: 'Thẻ Miễn Phí Ra Tù. Giữ lại để dùng khi cần.',
      en: 'Get Out of Jail Free. Keep until needed.',
    },
    effect: { type: 'getOutOfJailFree' },
  },
  {
    id: 'cc_go_jail',
    deck: 'chest',
    text: {
      vi: 'Đi thẳng vào Tù! Không qua Xuất Phát, không nhận $200.',
      en: 'Go directly to Jail! Do not pass GO, do not collect $200.',
    },
    effect: { type: 'goToJail' },
  },
  {
    id: 'cc_holiday',
    deck: 'chest',
    text: {
      vi: 'Quỹ nghỉ dưỡng đáo hạn: nhận $100.',
      en: 'Holiday fund matures: receive $100.',
    },
    effect: { type: 'cashDelta', amount: 100 },
  },
  {
    id: 'cc_tax_refund',
    deck: 'chest',
    text: {
      vi: 'Hoàn thuế thu nhập: nhận $20.',
      en: 'Income tax refund: collect $20.',
    },
    effect: { type: 'cashDelta', amount: 20 },
  },
  {
    id: 'cc_birthday',
    deck: 'chest',
    text: {
      vi: 'Chúc mừng sinh nhật! Mỗi người chơi mừng bạn $10.',
      en: 'It is your birthday! Collect $10 from every player.',
    },
    effect: { type: 'collectFromEach', amount: 10 },
  },
  {
    id: 'cc_life_insurance',
    deck: 'chest',
    text: {
      vi: 'Bảo hiểm đáo hạn: nhận $100.',
      en: 'Life insurance matures: collect $100.',
    },
    effect: { type: 'cashDelta', amount: 100 },
  },
  {
    id: 'cc_hospital',
    deck: 'chest',
    text: {
      vi: 'Thanh toán viện phí: trả $100.',
      en: 'Pay hospital fees of $100.',
    },
    effect: { type: 'cashDelta', amount: -100 },
  },
  {
    id: 'cc_school',
    deck: 'chest',
    text: {
      vi: 'Đóng học phí: trả $50.',
      en: 'Pay school fees of $50.',
    },
    effect: { type: 'cashDelta', amount: -50 },
  },
  {
    id: 'cc_consultancy',
    deck: 'chest',
    text: {
      vi: 'Nhận phí tư vấn dự án: $25.',
      en: 'Receive $25 consultancy fee.',
    },
    effect: { type: 'cashDelta', amount: 25 },
  },
  {
    id: 'cc_street_repairs',
    deck: 'chest',
    text: {
      vi: 'Đóng phí sửa đường phố: $40 mỗi Nhà và $115 mỗi Khách sạn.',
      en: 'Assessed for street repairs: $40 per House and $115 per Hotel.',
    },
    effect: { type: 'repairs', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'cc_beauty_prize',
    deck: 'chest',
    text: {
      vi: 'Giải nhì cuộc thi kiến trúc: nhận $10.',
      en: 'You won second prize in an architecture contest: collect $10.',
    },
    effect: { type: 'cashDelta', amount: 10 },
  },
  {
    id: 'cc_inherit',
    deck: 'chest',
    text: {
      vi: 'Nhận thừa kế tài sản: $100.',
      en: 'You inherit $100.',
    },
    effect: { type: 'cashDelta', amount: 100 },
  },
];
