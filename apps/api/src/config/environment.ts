import { plainToInstance, Type } from "class-transformer";
import { IsIn, IsInt, IsString, IsUrl, Min, validateSync } from "class-validator";

class EnvironmentVariables {
  @IsIn(["development", "test", "production"])
  NODE_ENV = "development";

  @IsString()
  DATABASE_URL!: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  API_PORT = 4000;

  @IsUrl({ require_tld: false })
  WEB_ORIGIN = "http://localhost:3000";
}

export function validateEnvironment(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) throw new Error(errors.toString());
  return validated;
}

