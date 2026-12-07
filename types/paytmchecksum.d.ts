declare module 'paytmchecksum' {
  class PaytmChecksum {
    static generateSignature(params: Record<string, unknown> | string, key: string): Promise<string>;
    static verifySignature(params: Record<string, unknown> | string, key: string, checksum: string): boolean;
    static generateSignatureByString(params: string, key: string): Promise<string>;
    static verifySignatureByString(params: string, key: string, checksum: string): boolean;
  }

  export = PaytmChecksum;
}
