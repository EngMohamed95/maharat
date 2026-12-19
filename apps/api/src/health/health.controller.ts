import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Public } from "../auth/auth.decorators";

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Get()
  @Public()
  @ApiOkResponse({ description: "API process is healthy" })
  getHealth() {
    return { status: "ok" as const, service: "maharat-api", timestamp: new Date().toISOString() };
  }
}

