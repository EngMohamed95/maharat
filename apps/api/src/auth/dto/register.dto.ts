import { IsIn, IsInt, IsOptional, Length, Matches, Max, Min, ValidateIf } from "class-validator";
import { LoginDto } from "./login.dto";

const forTutor = (dto: RegisterDto) => dto.kind === "tutor";

export class RegisterDto extends LoginDto {
  @Length(2, 120) @Matches(/\S.*\S/) displayName!: string;
  @IsIn(["student","tutor"]) kind!: "student" | "tutor";
  @ValidateIf(forTutor) @Length(5,180) @Matches(/\S/) headline!: string;
  @ValidateIf(forTutor) @Length(20,3000) @Matches(/\S/) biography!: string;
  @ValidateIf(forTutor) @IsIn(["ar","en","fr","de","es"]) language!: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000) rate?: number;
  @ValidateIf(forTutor) @IsInt() @Min(0) @Max(6) day!: number;
  @ValidateIf(forTutor) @IsInt() @Min(0) @Max(22) hour!: number;
}
