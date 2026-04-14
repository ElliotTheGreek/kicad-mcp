/**
 * Prompt registry for MCP prompts
 */

import { logger } from '../../utils/logger.js';

export interface PromptDefinition {
  name: string;
  description: string;
  arguments?: PromptArgument[];
}

export interface PromptArgument {
  name: string;
  description: string;
  required: boolean;
}

export interface PromptResult {
  description?: string;
  messages: PromptMessage[];
}

export interface PromptMessage {
  role: 'user' | 'assistant';
  content: {
    type: 'text';
    text: string;
  };
}

export type PromptHandler = (
  args: Record<string, string>
) => Promise<PromptResult>;

interface RegisteredPrompt {
  definition: PromptDefinition;
  handler: PromptHandler;
}

export class PromptRegistry {
  private prompts: Map<string, RegisteredPrompt> = new Map();

  /**
   * Register a prompt
   */
  register(definition: PromptDefinition, handler: PromptHandler): void {
    if (this.prompts.has(definition.name)) {
      logger.warn(`Prompt already registered: ${definition.name}, overwriting`);
    }

    this.prompts.set(definition.name, { definition, handler });
    logger.debug(`Prompt registered: ${definition.name}`);
  }

  /**
   * List all prompts
   */
  listPrompts(): PromptDefinition[] {
    return Array.from(this.prompts.values()).map(p => p.definition);
  }

  /**
   * Get a prompt
   */
  async getPrompt(
    name: string,
    args: Record<string, string>
  ): Promise<PromptResult> {
    const prompt = this.prompts.get(name);

    if (!prompt) {
      throw new Error(`Unknown prompt: ${name}`);
    }

    try {
      return await prompt.handler(args);
    } catch (error) {
      logger.error(`Prompt error: ${name}`, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Check if a prompt exists
   */
  hasPrompt(name: string): boolean {
    return this.prompts.has(name);
  }

  /**
   * Get prompt count
   */
  get count(): number {
    return this.prompts.size;
  }
}

// Create and export the registry instance
export const promptRegistry = new PromptRegistry();

// =============================================================================
// Register prompts
// =============================================================================

promptRegistry.register(
  {
    name: 'design-circuit',
    description: 'Start a guided circuit design workflow from requirements',
    arguments: [
      {
        name: 'purpose',
        description: 'What the circuit should accomplish (e.g., "LED driver for 350mA")',
        required: true,
      },
      {
        name: 'constraints',
        description: 'Any constraints like voltage, size, cost (optional)',
        required: false,
      },
    ],
  },
  async (args) => {
    const purpose = args.purpose || 'unspecified';
    const constraints = args.constraints || 'none specified';

    return {
      description: `Circuit design workflow for: ${purpose}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `I want to design a circuit with the following purpose: ${purpose}

Constraints: ${constraints}

Please help me:
1. Identify the components I'll need
2. Search for suitable parts using the component search tools
3. Create the schematic
4. Layout the PCB
5. Validate the design

Start by analyzing my requirements and suggesting an approach.`,
          },
        },
        {
          role: 'assistant',
          content: {
            type: 'text',
            text: `I'll help you design a circuit for: ${purpose}

Let me analyze your requirements and create a design plan.

**Step 1: Requirements Analysis**
Based on your description, I'll identify the key components and circuit topology needed.

**Step 2: Component Selection**
I'll use the component search tools to find suitable parts that meet your specifications.

**Step 3: Schematic Creation**
Once we have the components, I'll generate a schematic using the generate_schematic_from_description tool.

**Step 4: PCB Layout**
I'll set up the board and place components using intelligent placement algorithms.

**Step 5: Routing & Validation**
Finally, I'll auto-route the board and run DRC checks.

Let me start by searching for the main components. What is the input voltage for your circuit?`,
          },
        },
      ],
    };
  }
);

promptRegistry.register(
  {
    name: 'find-components',
    description: 'Search for components matching specific requirements',
    arguments: [
      {
        name: 'requirements',
        description: 'Component type and specifications (e.g., "SMD capacitor, 100nF, 50V, 0805")',
        required: true,
      },
    ],
  },
  async (args) => {
    const requirements = args.requirements || 'unspecified';

    return {
      description: `Component search for: ${requirements}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `I need to find components matching these requirements: ${requirements}

Please search for suitable parts and show me:
- Available options from different manufacturers
- Pricing and availability
- Which ones have KiCad symbols/footprints available`,
          },
        },
        {
          role: 'assistant',
          content: {
            type: 'text',
            text: `I'll search for components matching: ${requirements}

Let me use the search_components tool to find suitable parts from the Nexar/Octopart database. I'll look for:

1. **Parts that match your specifications**
2. **In-stock availability** from major distributors
3. **KiCad library availability** (symbols, footprints, 3D models)

Searching now...`,
          },
        },
      ],
    };
  }
);

promptRegistry.register(
  {
    name: 'troubleshoot-drc',
    description: 'Analyze and help fix DRC (Design Rule Check) violations',
    arguments: [],
  },
  async (_args) => {
    return {
      description: 'DRC troubleshooting workflow',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `I'm having DRC violations in my PCB design. Can you help me identify and fix them?`,
          },
        },
        {
          role: 'assistant',
          content: {
            type: 'text',
            text: `I'll help you troubleshoot your DRC violations.

Let me run the DRC check and analyze the results:

1. **First, I'll run run_drc** to get the current violations
2. **Then analyze each violation** by category (clearance, track width, etc.)
3. **Suggest fixes** for each type of issue
4. **Help you apply corrections** using the adjustment tools

Running DRC now...`,
          },
        },
      ],
    };
  }
);

promptRegistry.register(
  {
    name: 'optimize-layout',
    description: 'Get suggestions for improving PCB layout',
    arguments: [
      {
        name: 'focus',
        description: 'Optimization focus: "thermal", "EMI", "size", "cost", or "general"',
        required: false,
      },
    ],
  },
  async (args) => {
    const focus = args.focus || 'general';

    return {
      description: `PCB layout optimization (focus: ${focus})`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `I want to optimize my PCB layout with a focus on: ${focus}

Please analyze my current design and suggest improvements.`,
          },
        },
        {
          role: 'assistant',
          content: {
            type: 'text',
            text: `I'll analyze your PCB layout with a focus on ${focus} optimization.

Let me examine:

1. **Component placement** - Are components grouped logically?
2. **Routing efficiency** - Are traces optimized for ${focus === 'EMI' ? 'signal integrity' : focus === 'thermal' ? 'heat dissipation' : 'manufacturability'}?
3. **Design rules** - Are clearances and widths appropriate?
4. **Layer usage** - Is the layer stackup optimal?

I'll read the current board state and provide specific recommendations...`,
          },
        },
      ],
    };
  }
);

promptRegistry.register(
  {
    name: 'generate-documentation',
    description: 'Create comprehensive project documentation',
    arguments: [
      {
        name: 'format',
        description: 'Output format preference: "pdf", "html", or "markdown"',
        required: false,
      },
    ],
  },
  async (args) => {
    const format = args.format || 'pdf';

    return {
      description: `Generate project documentation (${format} format)`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Please generate comprehensive documentation for my KiCad project in ${format} format.

Include:
- Schematic diagrams
- PCB layout views
- Bill of Materials
- Assembly instructions
- Design specifications`,
          },
        },
        {
          role: 'assistant',
          content: {
            type: 'text',
            text: `I'll generate comprehensive documentation for your project in ${format} format.

**Documentation Package:**

1. **Schematic PDF** - Using export_schematic_pdf
2. **PCB Views** - Top, bottom, and layer views using generate_board_image
3. **Bill of Materials** - Using export_bom (CSV/Excel format)
4. **Gerber Files** - Using export_gerber for fabrication
5. **3D Model** - Using export_3d_model (STEP format)
6. **Assembly Drawings** - Component placement guides

Let me start generating these files...`,
          },
        },
      ],
    };
  }
);

logger.info(`Prompt registry initialized with ${promptRegistry.count} prompts`);
