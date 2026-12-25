import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config.js';

const TOKEN_EXPIRES_IN = '7d';

export function signToken(userId) {
  return jwt.sign({ sub: userId }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: TOKEN_EXPIRES_IN,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  });
}
