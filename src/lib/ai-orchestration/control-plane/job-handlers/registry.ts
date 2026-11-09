/**
 * @file registry.ts
 * @description Single canonical handler registry mapping supported MP08 job classes to
 *              their typed domain execution handlers.
 */

import type { ControlPlaneJobClass } from "../types";
import { type GovernedJobHandler } from "./types";

export class ControlPlaneHandlerRegistry {
  private readonly handlers = new Map<ControlPlaneJobClass, GovernedJobHandler>();

  /**
   * Registers a typed handler for a job class.
   * Throws if duplicate handler is registered for the same class.
   */
  register(jobClass: ControlPlaneJobClass, handler: GovernedJobHandler): void {
    if (this.handlers.has(jobClass)) {
      throw new Error(`DUPLICATE_HANDLER_REGISTERED: ${jobClass}`);
    }
    this.handlers.set(jobClass, handler);
  }

  /**
   * Replaces or registers a handler explicitly (for tests or custom injection).
   */
  overrideHandler(jobClass: ControlPlaneJobClass, handler: GovernedJobHandler): void {
    this.handlers.set(jobClass, handler);
  }

  /**
   * Resolves the handler for a job class.
   * Fails closed with UNREGISTERED_JOB_CLASS if missing.
   */
  getHandler(jobClass: ControlPlaneJobClass): GovernedJobHandler {
    const handler = this.handlers.get(jobClass);
    if (!handler) {
      throw new Error(`UNREGISTERED_JOB_CLASS: ${jobClass}`);
    }
    return handler;
  }

  hasHandler(jobClass: ControlPlaneJobClass): boolean {
    return this.handlers.has(jobClass);
  }

  getRegisteredClasses(): readonly ControlPlaneJobClass[] {
    return Array.from(this.handlers.keys());
  }
}
