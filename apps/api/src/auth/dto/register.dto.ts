import { IsTimeZone } from "../../common/regional";
import { Equals, IsEmail, IsIn, IsInt, IsOptional, Length, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { LoginDto } from "./login.dto";

const forTutor = (dto: RegisterDto) => dto.kind === "tutor";

export class SignupCodeDto {
  @IsEmail() @MaxLength(320) email!: string;
}

export class ResetPasswordDto extends SignupCodeDto {
  @Matches(/^[0-9]{6}$/) code!: string;
  @Length(8, 128) @Matches(/\S/) newPassword!: string;
}

export class RegisterDto extends LoginDto {
  @Matches(/^[0-9]{6}$/) code!: string;
  @Length(2, 120) @Matches(/\S.*\S/) displayName!: string;
  @IsOptional() @IsTimeZone() timeZone?: string;
  @Equals(true) acceptTerms!: boolean;
  @IsIn(["student","tutor"]) kind!: "student" | "tutor";
  @ValidateIf(forTutor) @Length(5,180) @Matches(/\S/) headline!: string;
  @ValidateIf(forTutor) @Length(20,3000) @Matches(/\S/) biography!: string;
  @ValidateIf(forTutor) @IsIn(["ar","en","fr","de","es"]) language!: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000) rate?: number;
  @ValidateIf(forTutor) @IsInt() @Min(0) @Max(6) day!: number;
  @ValidateIf(forTutor) @IsInt() @Min(0) @Max(22) hour!: number;
}
