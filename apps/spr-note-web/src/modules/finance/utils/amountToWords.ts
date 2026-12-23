const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const EN_TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

const BN_NUMS = [
  'শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
  'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ',
  'বিশ', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আঠাশ', 'উনত্রিশ',
  'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'উনচল্লিশ',
  'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'উনপঞ্চাশ',
  'পঞ্চাশ', 'একান্ন', 'বাহান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'উনষাট',
  'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'উনসত্তর',
  'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'উনআশি',
  'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'উননব্বই',
  'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
];

function convertBelowThousandEn(n: number): string {
  if (n === 0) return '';
  if (n < 20) return EN_ONES[n];
  if (n < 100) {
    const tens = EN_TENS[Math.floor(n / 10)];
    const rem = n % 10;
    return rem > 0 ? `${tens} ${EN_ONES[rem]}` : tens;
  }
  const hundreds = EN_ONES[Math.floor(n / 100)];
  const rem = n % 100;
  return rem > 0 ? `${hundreds} Hundred ${convertBelowThousandEn(rem)}` : `${hundreds} Hundred`;
}

function convertIntegerSouthAsianEn(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  const remCrore = num % 10000000;
  if (crore > 0) parts.push(`${convertIntegerSouthAsianEn(crore)} Crore`);

  const lakh = Math.floor(remCrore / 100000);
  const remLakh = remCrore % 100000;
  if (lakh > 0) parts.push(`${convertBelowThousandEn(lakh)} Lakh`);

  const thousand = Math.floor(remLakh / 1000);
  const remThousand = remLakh % 1000;
  if (thousand > 0) parts.push(`${convertBelowThousandEn(thousand)} Thousand`);

  if (remThousand > 0) parts.push(convertBelowThousandEn(remThousand));

  return parts.join(' ').trim();
}

function convertBelowHundredBn(n: number): string {
  if (n <= 0) return '';
  if (n < 100) return BN_NUMS[n] || '';
  return '';
}

function convertIntegerSouthAsianBn(num: number): string {
  if (num === 0) return 'শূন্য';
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  const remCrore = num % 10000000;
  if (crore > 0) parts.push(`${convertIntegerSouthAsianBn(crore)} কোটি`);

  const lakh = Math.floor(remCrore / 100000);
  const remLakh = remCrore % 100000;
  if (lakh > 0) parts.push(`${convertBelowHundredBn(lakh)} লক্ষ`);

  const thousand = Math.floor(remLakh / 1000);
  const remThousand = remLakh % 1000;
  if (thousand > 0) parts.push(`${convertBelowHundredBn(thousand)} হাজার`);

  const hundred = Math.floor(remThousand / 100);
  const remHundred = remThousand % 100;
  if (hundred > 0) parts.push(`${BN_NUMS[hundred]} শত`);
  if (remHundred > 0) parts.push(convertBelowHundredBn(remHundred));

  return parts.join(' ').trim();
}

export interface AmountToWordsOptions {
  language?: string;
  unitEn?: string;
  subunitEn?: string;
  unitBn?: string;
}

/**
 * Automatically converts numeric financial amounts to written words.
 * Supports South Asian institutional scales (Thousand, Lakh, Crore) in Bengali and English.
 */
export function convertAmountToWords(
  rawAmount: number | string | null | undefined,
  options: AmountToWordsOptions = {}
): string {
  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num <= 0) {
    return options.language === 'bn'
      ? `শূন্য ${options.unitBn || 'টাকা'}`
      : `Zero ${options.unitEn || 'Taka'} Only`;
  }

  const whole = Math.floor(num);
  const fraction = Math.round((num - whole) * 100);

  if (options.language === 'bn') {
    const unitBn = options.unitBn || 'টাকা';
    const wholeWords = convertIntegerSouthAsianBn(whole);
    if (fraction > 0) {
      return `${wholeWords} ${unitBn} ${convertBelowHundredBn(fraction)} পয়সা মাত্র`;
    }
    return `${wholeWords} ${unitBn} মাত্র`;
  }

  const unitEn = options.unitEn || 'Taka';
  const subunitEn = options.subunitEn || 'Paisa';
  const wholeWords = convertIntegerSouthAsianEn(whole);
  if (fraction > 0) {
    return `${wholeWords} ${unitEn} and ${convertBelowThousandEn(fraction)} ${subunitEn} Only`;
  }
  return `${wholeWords} ${unitEn} Only`;
}
