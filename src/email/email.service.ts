import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly transporter: nodemailer.Transporter | null;
  private readonly from: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    this.from =
      this.configService.get<string>('EMAIL_FROM') ?? 'NestJS <no-reply@example.com>';
    this.transporter =
      host && user && pass
        ? nodemailer.createTransport({
            host,
            port,
            secure:
              this.configService.get<string>('SMTP_SECURE') === 'true',
            auth: { user, pass },
          })
        : null;
  }

  async sendEmailVerificationOtp(email: string, otp: string): Promise<void> {
    await this.send(
      email,
      'Confirm your email',
      `Your email confirmation OTP is ${otp}. It expires in 10 minutes.`,
    );
  }

  async sendPasswordResetOtp(email: string, otp: string): Promise<void> {
    await this.send(
      email,
      'Reset your password',
      `Your password reset OTP is ${otp}. It expires in 10 minutes.`,
    );
  }

  private async send(to: string, subject: string, text: string): Promise<void> {
    if (!this.transporter) {
      throw new ServiceUnavailableException(
        'Email service is not configured',
      );
    }

    await this.transporter.sendMail({
      from: this.from,
      to,
      subject,
      text,
    });
  }
}
