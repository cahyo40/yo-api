import {
  InputData,
  jsonInputForTargetLanguage,
  quicktype,
  type TargetLanguage,
} from "quicktype-core";

export type GenerateCodeArgs = {
  targetLanguage: TargetLanguage;
  typeName: string;
  jsonText: string;
  options: Record<string, boolean | string>;
};

export async function generateCode(args: GenerateCodeArgs): Promise<string> {
  const jsonInput = jsonInputForTargetLanguage(
    args.targetLanguage,
    undefined,
    false,
    args.options
  );
  await jsonInput.addSource({
    name: args.typeName,
    samples: [args.jsonText],
  });

  const inputData = new InputData();
  inputData.addInput(jsonInput);

  const { lines } = await quicktype({
    lang: args.targetLanguage,
    inputData,
    rendererOptions: args.options as Record<string, unknown>,
  });

  return lines.join("\n");
}
