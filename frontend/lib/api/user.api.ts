import { BaseApiService } from './base';
import { UserBasic } from '../types';

export const userApi = new BaseApiService<UserBasic>('/users');
