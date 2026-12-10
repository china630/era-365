import { Injectable } from "@nestjs/common";
import { blindIndex, encryptText, normalizeVoen, blindIndexCandidates } from "./pii-crypto.util";

@Injectable()
export class PiiCryptoService {
  normalizeVoen(value: string): string {
    return normalizeVoen(value);
  }

  blindIndexForVoen(value: string): string {
    return blindIndex("voen", value);
  }

  blindIndexCandidatesForVoen(value: string): string[] {
    return blindIndexCandidates("voen", value);
  }

  encryptVoen(value: string): string {
    return encryptText(this.normalizeVoen(value));
  }
}
