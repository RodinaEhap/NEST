import {
  Body,
  Controller,
  Headers,
  Post,
} from '@nestjs/common';
import { ExecutionResult } from 'graphql';
import { GraphqlRequestDto } from './dto/graphql-request.dto';
import { GraphqlService } from './graphql.service';

@Controller('graphql')
export class GraphqlController {
  constructor(private readonly graphqlService: GraphqlService) {}

  @Post()
  execute(
    @Body() body: GraphqlRequestDto,
    @Headers('authorization') authorization?: string,
  ): Promise<ExecutionResult> {
    return this.graphqlService.execute(
      body.query,
      body.variables,
      authorization,
    );
  }
}
