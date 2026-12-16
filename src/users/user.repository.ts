import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRole } from './user-role';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UserRepository {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  create(user: CreateUserDto): Promise<UserDocument> {
    return new this.userModel(user).save();
  }

  findAll(role?: UserRole): Promise<UserDocument[]> {
    return this.userModel.find(role ? { role } : {}).exec();
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).select('+password').exec();
  }
}
