export interface CardPayment {
  number: string;
  cardholderName: string;
  expirationDate: string;
  cvv: string;
}

export interface PaymentResponse {
  success: boolean;
  message: string;
  transactionId?: string;
}

