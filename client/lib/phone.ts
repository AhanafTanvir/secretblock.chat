/**
 * Turns what people type into international format, or null if it cannot be a
 * phone number. Numbers without a country code are read as Bangladeshi.
 */
export function toInternationalPhone(input: string): string | null {
  const typed = input.replace(/[\s().-]/g, '').replace(/^00/, '+');
  let phone = typed;
  if (/^01\d{9}$/.test(typed)) phone = `+88${typed}`;
  else if (/^1\d{9}$/.test(typed)) phone = `+880${typed}`;
  else if (/^8801\d{9}$/.test(typed)) phone = `+${typed}`;
  else if (/^\+88001\d{9}$/.test(typed)) phone = typed.replace('+8800', '+880');

  if (phone.startsWith('+880')) return /^\+8801[3-9]\d{8}$/.test(phone) ? phone : null;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}
