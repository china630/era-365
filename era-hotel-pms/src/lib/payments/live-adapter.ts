import { PaymentAdapterError } from '@/lib/payments/errors';
import type { AcquirerAdapter, AcquirerCommandInput, AcquirerCommandResult, HotelPaymentProviderCode } from '@/lib/payments/types';

/**
 * Local bank acquirer. Without credentials the call fails closed.
 * With credentials the adapter stays STUB until the bank certifies it.
 * It never returns a synthetic approval.
 */
export class LiveBankAcquirerAdapter implements AcquirerAdapter {
  readonly provider: HotelPaymentProviderCode;

  constructor(
    provider: HotelPaymentProviderCode,
    private readonly credentials: string | null,
  ) {
    this.provider = provider;
  }

  private refuse(): never {
    if (!this.credentials) {
      throw new PaymentAdapterError(
        'ACQUIRER_NOT_CONFIGURED',
        'Live acquirer credentials are not configured',
        409,
      );
    }
    throw new PaymentAdapterError(
      'ACQUIRER_STUB',
      'Live acquirer stays STUB until certification',
      501,
    );
  }

  async createPaymentLink(_input: AcquirerCommandInput & { paymentUrl: string }): Promise<AcquirerCommandResult> {
    this.refuse();
  }

  async createPreAuth(_input: AcquirerCommandInput): Promise<AcquirerCommandResult> {
    this.refuse();
  }

  async capture(_input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult> {
    this.refuse();
  }

  async void(_input: { externalRef: string }): Promise<AcquirerCommandResult> {
    this.refuse();
  }

  async refund(_input: { externalRef: string; amount: number }): Promise<AcquirerCommandResult> {
    this.refuse();
  }

  verifyWebhook(_canonicalBody: string, _signature: string, _key: string): boolean {
    this.refuse();
  }

  async getStatus(_externalRef: string): Promise<null> {
    this.refuse();
  }
}
