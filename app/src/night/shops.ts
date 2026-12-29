// What each shop is called, and the colour of the lotus that hangs at its door. The words are the course's own wherever it has them:
// `item` is the course word, with its recording. Without one there is no recording yet, and the name is only shown.
export interface Shop { item?: string; thai?: string; roman?: string; en?: string; /** its own colour, never green */ c: [number, number, number]; /** the sound it has inside */ hum?: 'spa' | 'bar' | 'coffee' | 'pharmacy' | 'hotel' | 'market' }
export const SHOP: Record<string, Shop> = {
  house0: { item: 'noodles', c: [1, 0.2, 0.08], hum: 'market' }, house1: { item: 'pharmacy', c: [0.5, 0.85, 1], hum: 'pharmacy' },
  house2: { thai: 'ร้านสะดวกซื้อ', roman: 'ráan-sà-dùak-sʉ́ʉ', en: 'convenience store', c: [0.12, 0.5, 1], hum: 'pharmacy' }, house3: { item: 'thai-massage', c: [0.72, 0.18, 1], hum: 'spa' },
  house4: { item: 'bar', c: [1, 0.1, 0.2], hum: 'bar' }, house5: { item: 'coffee', c: [1, 0.56, 0.16], hum: 'coffee' }, house6: { item: 'pad-thai', c: [1, 0.36, 0.05], hum: 'market' },
  house7: { thai: 'ผลไม้', roman: 'pǒn-lá-mái', en: 'fruit', c: [1, 0.74, 0.08], hum: 'market' }, house8: { thai: 'ตัดสูท', roman: 'dtàt-sùut', en: 'suits made to measure', c: [0.16, 0.28, 1] },
  house9: { item: 'bar', c: [0.36, 0.36, 1], hum: 'bar' }, house10: { item: 'rent-a-scooter', c: [1, 0.14, 0.6] }, house11: { item: 'foot-massage', c: [1, 0.46, 0.3], hum: 'spa' }, house12: { item: 'restaurant', c: [0.95, 0.08, 0.16], hum: 'market' },
  tower0: { item: 'hotel', c: [1, 0.68, 0.24], hum: 'hotel' }, tower1: { thai: 'สำนักงาน', roman: 'sǎm-nák-ngaan', en: 'offices', c: [0.34, 0.56, 1], hum: 'hotel' }, tower2: { thai: 'ห้างสรรพสินค้า', roman: 'hâang-sàp-pá-sǐn-káa', en: 'department store', c: [0.6, 0.22, 1], hum: 'hotel' },
  tower3: { thai: 'อพาร์ตเมนต์', roman: 'à-páat-mén', en: 'apartments', c: [1, 0.44, 0.34], hum: 'hotel' }, tower4: { item: 'hospital', c: [0.62, 0.88, 1], hum: 'pharmacy' },
};
export const kindOf = (key: string) => key.slice(0, key.indexOf('.'));
