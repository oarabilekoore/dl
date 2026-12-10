import { Parser, tokTypes as tt, type Node } from "acorn";
import { generate, GENERATOR } from "astring";

export interface ComponentNode extends Node {
  type: "ComponentExpression";
  name: string;
  properties: ComponentPropertyNode[];
  children: ComponentNode[];
}

export interface ComponentPropertyNode extends Node {
  type: "ComponentProperty";
  key: string;
  value: Node;
}

type AcornInternal = Parser & {
  type: any;
  value: any;
  parseExprAtom(refDestructuringErrors?: any): Node;
  parseMaybeAssign(): Node;
  startNode(): any;
  finishNode(node: any, type: string): any;
  next(): void;
  expect(type: any): void;
  eat(type: any): boolean;
};

export function qmlPlugin(BaseParser: typeof Parser) {
  return class QmlParser extends BaseParser {
    parseExprAtom(this: AcornInternal, refDestructuringErrors?: any): Node {
      if (this.type === tt.name) {
        const startPos = this.start;
        const name = this.value;
        const savedPos = this.pos;
        const savedType = this.type;
        const savedValue = this.value;

        this.next();
        if (this.type === tt.braceL) {
          return this.parseComponent(startPos, name);
        }

        this.pos = savedPos;
        this.type = savedType;
        this.value = savedValue;
      }

      return super.parseExprAtom(refDestructuringErrors);
    }

    parseComponent(this: AcornInternal, startPos: number, name: string): ComponentNode {
      const node = this.startNode();
      node.start = startPos;
      node.name = name;
      node.properties = [];
      node.children = [];

      this.expect(tt.braceL);

      while (this.type !== tt.braceR && this.type !== tt.eof) {
        const itemName = this.value;
        const itemStart = this.start;
        this.expect(tt.name);

        if (this.eat(tt.colon)) {
          const prop = this.startNode();
          prop.start = itemStart;
          prop.key = itemName;
          prop.value = this.parseMaybeAssign();
          node.properties.push(this.finishNode(prop, "ComponentProperty"));
          this.eat(tt.semi);
        } else if (this.type === tt.braceL) {
          node.children.push(this.parseComponent(itemStart, itemName));
        } else {
          this.unexpected();
        }
      }

      this.expect(tt.braceR);
      return this.finishNode(node, "ComponentExpression");
    }
  };
}

const html_generator = {
  ...GENERATOR,
  ComponentExpression(node: ComponentNode, state: any) {
    state.write(`h(${JSON.stringify(node.name)}, {`);
    node.properties.forEach((prop, i) => {
      if (i > 0) state.write(", ");
      state.write(`${prop.key}: `);
      this[prop.value.type](prop.value, state);
    });

    state.write("}, [");

    node.children.forEach((child, i) => {
      if (i > 0) state.write(", ");
      this[child.type](child, state);
    });

    state.write("])");
  },
};

const dlParser = Parser.extend(qmlPlugin);

export function compile(code: string): string {
  const ast = dlParser.parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
  });
  const js = generate(ast, { generator: html_generator });
  return `import { h } from "/src/runtime.ts";\n${js}`;
}
