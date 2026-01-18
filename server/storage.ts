// Storage interface - not used in this application
// This application is stateless and doesn't require data persistence

export interface IStorage {}

export class MemStorage implements IStorage {
  constructor() {}
}

export const storage = new MemStorage();
