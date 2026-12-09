// Composition root: the only place that knows how the pieces are wired together.
import { prisma } from "@/lib/prisma";
import { PLAYGROUND_CONFIG } from "@/lib/playground/config";
import { PlaygroundRepository } from "@/lib/playground/repositories/playground.repository";
import { StorageRepository } from "@/lib/playground/repositories/storage.repository";
import { PublishService } from "@/lib/playground/services/publish.service";

export const storageRepository = new StorageRepository(
  PLAYGROUND_CONFIG.storageRoot,
);

export const publishService = new PublishService(
  new PlaygroundRepository(prisma),
  storageRepository,
);