import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

export class CreateTableDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsNumber()
  @Min(1)
  capacity!: number;
}
