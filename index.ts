import { Parser, tokTypes as tt, type Node } from "acorn";
import { generate, GENERATOR } from "astring"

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

// Expose the internal Acorn methods we need to override/call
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
      // If we see an Identifier followed by `{`, parse it as a QML-style component
      if (this.type === tt.name) {
        const startPos = this.start;
        const name = this.value;
        // Peek ahead: if next token isn't `{`, fall back to normal JS identifier
        const savedPos = this.pos;
        const savedType = this.type;
        const savedValue = this.value;

        this.next();
        if (this.type === tt.braceL) {
          return this.parseComponent(startPos, name);
        }

        // Restore state if it wasn't a component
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

      this.expect(tt.braceL); // consume '{'

      while (this.type !== tt.braceR && this.type !== tt.eof) {
        const itemName = this.value;
        const itemStart = this.start;
        this.expect(tt.name);

        if (this.eat(tt.colon)) {
          // Property: `width: 100`
          const prop = this.startNode();
          prop.start = itemStart;
          prop.key = itemName;
          prop.value = this.parseMaybeAssign();
          node.properties.push(this.finishNode(prop, "ComponentProperty"));
          this.eat(tt.semi); // optional semicolon
        } else if (this.type === tt.braceL) {
          // Nested component: `Text { ... }`
          node.children.push(this.parseComponent(itemStart, itemName));
        } else {
          this.unexpected();
        }
      }

      this.expect(tt.braceR); // consume '}'
      return this.finishNode(node, "ComponentExpression");
    }
  };
}

const html_generator = {
  ...GENERATOR, 
  ComponentExpression(node: ComponentNode, state:any) {
    state.write(`h(${JSON.stringify(node.name)}, {`);
    node.properties.forEach((prop, i) => {
      if (i > 0) state.write(", ");
      state.write(`${prop.key}: `);
      // Delegate property value back to astring's standard JS printer
      this[prop.value.type](prop.value, state);
    });

    state.write("}, [");

    node.children.forEach((child, i) => {
      if (i > 0) state.write(", ");
      this[child.type](child, state);
    });

    state.write("])");
  }
}

function h(type:string, props: Record<string,any>, children: HTMLElement[]): HTMLElement {
  const el = document.createElement(type);

  for (const [key, val] of Object.entries(props)) {
    if (key === "text") {
      el.textContent = String(val);
    } else if (key === "width" || key === "height") {
      el.style[key] = typeof val === "number" ? `${val}px` : val;
    } else if (key.startsWith("on") && typeof val === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else {
      el.style[key as any] = val;
    }
  }

  for (const child of children) {
    el.appendChild(child);
  }

  return el;
}

const dlParser = Parser.extend(qmlPlugin);
const ast = dlParser.parse(
  `
  div {
    width: 100
    height: 200
    p {
      text: "Hello"
    }
  }
  `,
  { ecmaVersion: "latest" }
);
const js = generate(ast, {generator: html_generator});
console.log(js)

const rootEl = new Function("h", `return ${js}`)(h) as HTMLElement;

const view = document.getElementById("app");
view?.appendChild(rootEl);
