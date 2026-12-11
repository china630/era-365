export class PaymentAdapterError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'PaymentAdapterError';
    this.code = code;
    this.status = status;
  }
}
