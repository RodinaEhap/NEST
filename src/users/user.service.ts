import { Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRepository } from './user.repository';
import { UserRole } from './user-role';
import { UserDocument } from './schemas/user.schema';

export type UserResponse = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

@Injectable()
export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async create(user: CreateUserDto): Promise<UserResponse> {
    return this.toResponse(await this.userRepository.create(user));
  }

  async findAll(role?: UserRole): Promise<UserResponse[]> {
    const users = await this.userRepository.findAll(role);
    return users.map((user) => this.toResponse(user));
  }

  private toResponse(user: UserDocument): UserResponse {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }
}
