import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../config';

export interface JwtUserPayload {
  userId: string;
  role: string;
  email: string;
}

export const hashPassword = async (password: string): Promise<string> => {
  return await bcrypt.hash(password, config.saltRounds);
};

export const comparePassword = async (password: string, hash: string): Promise<boolean> => {
  return await bcrypt.compare(password, hash);
};

export const generateToken = (userId: string, role?: string, email?: string): string => {
  return jwt.sign(
    { userId, role: role || 'developer', email: (email || '').toLowerCase().trim() },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as any }
  );
};

export const verifyToken = (token: string): JwtUserPayload | null => {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as any;
    if (!decoded || !decoded.userId) return null;
    return {
      userId: decoded.userId,
      role: decoded.role || 'developer',
      email: decoded.email || ''
    };
  } catch (err) {
    return null;
  }
};


