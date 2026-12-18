export function mobileMoneyLabel(currency: string) {
  switch (currency) {
    case "UGX":
      return "MTN or Airtel Money";
    case "KES":
      return "M-Pesa";
    case "RWF":
      return "MTN or Airtel Money";
    case "TZS":
      return "M-Pesa, Tigo Pesa or Airtel Money";
    case "GHS":
      return "MTN, Vodafone or AirtelTigo Money";
    default:
      return "Mobile Money";
  }
}
