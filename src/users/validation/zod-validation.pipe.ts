import { BadRequestException, PipeTransform } from '@nestjs/common';
import zod from 'zod';

export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: zod.ZodType) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(zod.treeifyError(result.error));
    }

    return result.data;
  }
}
