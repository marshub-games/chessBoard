import {
    _decorator,
    BlockInputEvents,
    Camera,
    Canvas,
    Color,
    Component,
    EventMouse,
    EventTouch,
    Game,
    Graphics,
    HorizontalTextAlignment,
    Label,
    LabelOutline,
    Layers,
    Node,
    ResolutionPolicy,
    Sprite,
    SpriteFrame,
    Tween,
    UIOpacity,
    UITransform,
    Vec3,
    VerticalTextAlignment,
    game,
    profiler,
    resources,
    sys,
    tween,
    view,
} from 'cc';
import { BoardModel } from './core/BoardModel';
import { ComputerAI } from './core/ComputerAI';
import { CellPosition, CellState, GamePhase } from './core/GameTypes';
import { MAX_STAMINA, ROUND_STAMINA_COST, StaminaSnapshot, StaminaSystem } from './core/StaminaSystem';
import { WinChecker } from './core/WinChecker';
import { Feedback } from './platform/Feedback';

const { ccclass } = _decorator;

const DESIGN_WIDTH = 720;
const MIN_DESIGN_HEIGHT = 1280;
const CELL_SIZE = 82;
const GRID_WIDTH = CELL_SIZE * 7;
const GRID_HEIGHT = CELL_SIZE * 6;
const BOARD_WIDTH = 664;
const BOARD_HEIGHT = 590;
const BOARD_Y = -5;
const PIECE_RADIUS = 32;
const STAMINA_STORAGE_KEY = 'connect-four-stamina-v1';

const COLORS = {
    background: new Color(9, 15, 32, 255),
    panel: new Color(21, 34, 64, 255),
    panelLight: new Color(31, 50, 91, 255),
    boardDark: new Color(13, 52, 128, 255),
    board: new Color(32, 109, 244, 255),
    boardLight: new Color(69, 145, 255, 255),
    hole: new Color(8, 20, 47, 255),
    player: new Color(244, 66, 89, 255),
    playerLight: new Color(255, 128, 141, 255),
    computer: new Color(255, 194, 38, 255),
    computerLight: new Color(255, 229, 117, 255),
    accent: new Color(86, 226, 255, 255),
    text: new Color(244, 248, 255, 255),
    muted: new Color(150, 166, 198, 255),
    success: new Color(93, 238, 161, 255),
    danger: new Color(255, 105, 122, 255),
};

type PointerEvent = EventTouch | EventMouse;

@ccclass('ChessGame')
export class ChessGame extends Component {
    private readonly board = new BoardModel();
    private readonly ai = new ComputerAI(5);
    private readonly feedback = new Feedback();
    private readonly pieces = new Map<string, Node>();

    private phase = GamePhase.Initializing;
    private roundId = 0;
    private elapsed = 0;
    private playerScore = 0;
    private computerScore = 0;
    private hidden = false;
    private selectedColumn = 3;
    private stamina = new StaminaSystem();
    private staminaUiAccumulator = 0;

    private content!: Node;
    private gameBackgroundNode!: Node;
    private gameBackgroundSprite!: Sprite;
    private backgroundGraphics!: Graphics;
    private boardNode!: Node;
    private pieceLayer!: Node;
    private inputLayer!: Node;
    private indicator!: Node;
    private indicatorGraphics!: Graphics;
    private turnCardGraphics!: Graphics;
    private turnDotGraphics!: Graphics;
    private turnLabel!: Label;
    private timerLabel!: Label;
    private playerScoreLabel!: Label;
    private computerScoreLabel!: Label;
    private soundLabel!: Label;
    private resultOverlay!: Node;
    private resultShade!: Graphics;
    private resultTitle!: Label;
    private homeRoot!: Node;
    private homeBackgroundNode!: Node;
    private homeBackgroundSprite!: Sprite;
    private homeShade!: Graphics;
    private homeStartButton!: Node;
    private homeStaminaLabel!: Label;
    private homeRecoveryLabel!: Label;

    start(): void {
        profiler.hideStats();
        view.setDesignResolutionSize(DESIGN_WIDTH, MIN_DESIGN_HEIGHT, ResolutionPolicy.FIXED_WIDTH);
        this.ensureCanvas();
        this.stamina = this.loadStamina();
        this.buildInterface();
        this.bindLifecycle();
        this.layout();
        this.showHome();
        this.loadGameBackground();
        this.loadHomeBackground();
    }

    update(deltaTime: number): void {
        this.staminaUiAccumulator += deltaTime;
        if (this.staminaUiAccumulator >= 0.5) {
            this.staminaUiAccumulator = 0;
            this.updateStaminaUI();
        }
        if (this.hidden || this.phase === GamePhase.GameOver || this.phase === GamePhase.Initializing || this.phase === GamePhase.MainMenu) return;
        this.elapsed += deltaTime;
        this.timerLabel.string = this.formatTimer(this.elapsed);
    }

    private ensureCanvas(): void {
        const canvas = this.node.getComponent(Canvas) ?? this.node.addComponent(Canvas);
        const transform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
        transform.setContentSize(DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        let camera = canvas.cameraComponent;
        if (!camera) {
            const cameraNode = new Node('Camera');
            cameraNode.layer = Layers.Enum.DEFAULT;
            cameraNode.parent = this.node;
            camera = cameraNode.addComponent(Camera);
            camera.projection = Camera.ProjectionType.ORTHO;
            camera.orthoHeight = MIN_DESIGN_HEIGHT / 2;
            camera.near = 0;
            camera.far = 2000;
            camera.visibility = Layers.Enum.UI_2D;
            canvas.cameraComponent = camera;
        }
        camera.clearColor = COLORS.background;

        this.content = this.createNode('GameRoot', this.node, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
    }

    private buildInterface(): void {
        this.gameBackgroundNode = this.createNode('GameBackground', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.gameBackgroundSprite = this.gameBackgroundNode.addComponent(Sprite);
        this.gameBackgroundSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.backgroundGraphics = this.createGraphics('Background', this.content);

        const header = this.createNode('Header', this.content, DESIGN_WIDTH, 260);
        const title = this.createLabel(header, 'Title', 'CONNECT FOUR', 46, COLORS.text, true);
        title.node.setPosition(0, 0);

        const restartButton = this.createButton(this.content, 'RestartButton', '↻  RESTART', 132, 54, () => {
            this.tryStartRound();
        });
        restartButton.setPosition(278, 0);

        const soundButton = this.createButton(this.content, 'SoundButton', 'SOUND  ON', 132, 54, () => {
            const enabled = this.feedback.toggle();
            this.soundLabel.string = enabled ? 'SOUND  ON' : 'SOUND OFF';
        });
        soundButton.setPosition(-278, 0);
        this.soundLabel = soundButton.getChildByName('Label')!.getComponent(Label)!;

        const scoreRow = this.createNode('ScoreRow', this.content, 520, 76);
        this.createScoreCard(scoreRow, -142, 'YOU', COLORS.player, true);
        this.createScoreCard(scoreRow, 142, 'CPU', COLORS.computer, false);

        const turnCard = this.createNode('TurnCard', this.content, 356, 62);
        this.turnCardGraphics = turnCard.addComponent(Graphics);
        this.turnDotGraphics = this.createGraphics('TurnDot', turnCard);
        this.turnDotGraphics.node.setPosition(-137, 0);
        this.turnLabel = this.createLabel(turnCard, 'TurnLabel', '', 22, COLORS.text, true);
        this.turnLabel.node.setPosition(15, 0);

        this.boardNode = this.createNode('Board', this.content, BOARD_WIDTH, BOARD_HEIGHT + 120);
        this.drawBoard(this.createGraphics('BoardFrame', this.boardNode));
        this.pieceLayer = this.createNode('Pieces', this.boardNode, GRID_WIDTH, GRID_HEIGHT);

        this.indicator = this.createNode('DropIndicator', this.boardNode, CELL_SIZE, 96);
        this.indicatorGraphics = this.indicator.addComponent(Graphics);
        this.drawIndicator(false);
        this.indicator.setPosition(this.columnX(this.selectedColumn), GRID_HEIGHT / 2 + 70);

        this.inputLayer = this.createNode('InputLayer', this.boardNode, BOARD_WIDTH, BOARD_HEIGHT + 110);
        this.inputLayer.on(Node.EventType.TOUCH_START, this.onPointerMove, this);
        this.inputLayer.on(Node.EventType.TOUCH_MOVE, this.onPointerMove, this);
        this.inputLayer.on(Node.EventType.TOUCH_END, this.onPointerEnd, this);
        this.inputLayer.on(Node.EventType.TOUCH_CANCEL, this.onPointerCancel, this);
        this.inputLayer.on(Node.EventType.MOUSE_MOVE, this.onPointerMove, this);

        this.timerLabel = this.createLabel(this.content, 'Timer', '00:00', 24, COLORS.accent, true);

        this.buildResultOverlay();
        this.buildHomePage();
    }

    private buildHomePage(): void {
        this.homeRoot = this.createNode('HomePage', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.homeRoot.addComponent(BlockInputEvents);

        this.homeBackgroundNode = this.createNode('HomeBackground', this.homeRoot, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.homeBackgroundSprite = this.homeBackgroundNode.addComponent(Sprite);
        this.homeBackgroundSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        this.homeShade = this.createGraphics('HomeShade', this.homeRoot);

        const title = this.createLabel(this.homeRoot, 'HomeTitle', 'CONNECT FOUR', 66, COLORS.text, true);
        title.node.getComponent(UITransform)!.setContentSize(640, 105);

        const titleAccent = this.createGraphics('TitleAccent', this.homeRoot);
        titleAccent.fillColor = COLORS.player;
        titleAccent.roundRect(-68, -4, 56, 8, 4);
        titleAccent.fill();
        titleAccent.fillColor = COLORS.computer;
        titleAccent.roundRect(12, -4, 56, 8, 4);
        titleAccent.fill();

        const staminaPanel = this.createNode('StaminaPanel', this.homeRoot, 350, 88);
        const staminaBackground = staminaPanel.addComponent(Graphics);
        staminaBackground.fillColor = new Color(5, 15, 38, 220);
        staminaBackground.roundRect(-175, -44, 350, 88, 28);
        staminaBackground.fill();
        staminaBackground.strokeColor = new Color(86, 226, 255, 120);
        staminaBackground.lineWidth = 2;
        staminaBackground.roundRect(-174, -43, 348, 86, 27);
        staminaBackground.stroke();
        const staminaIcon = this.createGraphics('StaminaIcon', staminaPanel);
        staminaIcon.fillColor = COLORS.computer;
        staminaIcon.moveTo(-135, 22);
        staminaIcon.lineTo(-112, 22);
        staminaIcon.lineTo(-124, 2);
        staminaIcon.lineTo(-105, 2);
        staminaIcon.lineTo(-137, -28);
        staminaIcon.lineTo(-126, -7);
        staminaIcon.lineTo(-145, -7);
        staminaIcon.close();
        staminaIcon.fill();
        this.homeStaminaLabel = this.createLabel(staminaPanel, 'StaminaValue', '', 25, COLORS.text, true);
        this.homeStaminaLabel.node.getComponent(UITransform)!.setContentSize(245, 40);
        this.homeStaminaLabel.node.setPosition(25, 15);
        this.homeRecoveryLabel = this.createLabel(staminaPanel, 'RecoveryTimer', '', 15, COLORS.accent, false);
        this.homeRecoveryLabel.node.getComponent(UITransform)!.setContentSize(245, 28);
        this.homeRecoveryLabel.node.setPosition(25, -19);

        this.homeStartButton = this.createButton(this.homeRoot, 'StartGameButton', '', 430, 88, () => {
            this.tryStartRound();
        }, COLORS.board);
        this.homeStartButton.addComponent(UIOpacity);

        const startGlow = this.createGraphics('StartGlow', this.homeStartButton);
        startGlow.strokeColor = new Color(COLORS.accent.r, COLORS.accent.g, COLORS.accent.b, 100);
        startGlow.lineWidth = 4;
        startGlow.roundRect(-222, -50, 444, 100, 50);
        startGlow.stroke();

        title.node.setPosition(0, 0);
        titleAccent.node.setPosition(0, 0);
        staminaPanel.setPosition(0, 0);
        this.updateStaminaUI();
    }

    private loadGameBackground(): void {
        resources.load('images/gameplay-bg-arena/spriteFrame', SpriteFrame, (error, frame) => {
            if (error) {
                console.warn('[Game] Background image could not be loaded; using the color fallback.', error);
                return;
            }
            if (!this.isValid || !this.gameBackgroundSprite?.isValid) return;
            this.gameBackgroundSprite.spriteFrame = frame;
            this.layout();
        });
    }

    private loadHomeBackground(): void {
        resources.load('images/home-bg-connect-four/spriteFrame', SpriteFrame, (error, frame) => {
            if (error) {
                console.warn('[Home] Background image could not be loaded; using the color fallback.', error);
                return;
            }
            if (!this.isValid || !this.homeBackgroundSprite?.isValid) return;
            this.homeBackgroundSprite.spriteFrame = frame;
            // Redraw the shade as well: the first layout paints an opaque fallback
            // while the resource is loading, which must be cleared once the image arrives.
            this.layout();
        });
    }

    private showHome(): void {
        this.roundId += 1;
        this.unscheduleAllCallbacks();
        this.phase = GamePhase.MainMenu;
        this.elapsed = 0;
        this.resultOverlay.active = false;
        this.indicator.active = false;
        this.homeRoot.active = true;
        this.updateStaminaUI();
    }

    private tryStartRound(): void {
        const now = Date.now();
        if (!this.stamina.spend(ROUND_STAMINA_COST, now)) {
            this.feedback.click();
            this.showHome();
            return;
        }
        this.persistStamina();
        this.updateStaminaUI(now);
        this.feedback.click();
        this.homeRoot.active = false;
        this.restartRound();
    }

    private loadStamina(): StaminaSystem {
        try {
            const saved = sys.localStorage.getItem(STAMINA_STORAGE_KEY);
            if (!saved) return new StaminaSystem();
            return new StaminaSystem(JSON.parse(saved) as Partial<StaminaSnapshot>);
        } catch (error) {
            console.warn('[Stamina] Saved data could not be read; using a full meter.', error);
            return new StaminaSystem();
        }
    }

    private persistStamina(): void {
        try {
            sys.localStorage.setItem(STAMINA_STORAGE_KEY, JSON.stringify(this.stamina.toSnapshot()));
        } catch (error) {
            console.warn('[Stamina] Progress could not be saved.', error);
        }
    }

    private updateStaminaUI(now = Date.now()): void {
        if (!this.homeStaminaLabel?.isValid || !this.homeStartButton?.isValid) return;
        if (this.stamina.sync(now)) this.persistStamina();

        const value = this.stamina.value;
        const canStart = value >= ROUND_STAMINA_COST;
        this.homeStaminaLabel.string = `STAMINA  ${value} / ${MAX_STAMINA}`;
        if (this.stamina.isFull) {
            this.homeRecoveryLabel.string = 'STAMINA FULL';
        } else {
            const seconds = Math.ceil(this.stamina.millisecondsUntilNext(now) / 1000);
            const minutes = Math.floor(seconds / 60);
            const remainder = seconds % 60;
            const remainderText = remainder < 10 ? `0${remainder}` : String(remainder);
            this.homeRecoveryLabel.string = `${minutes}:${remainderText} until +1`;
        }

        const startLabel = this.homeStartButton.getChildByName('Label')!.getComponent(Label)!;
        startLabel.string = canStart ? `START GAME  -${ROUND_STAMINA_COST}` : 'NOT ENOUGH STAMINA';
        startLabel.color = canStart ? COLORS.text : COLORS.muted;
        this.homeStartButton.getComponent(UIOpacity)!.opacity = canStart ? 255 : 125;
    }

    private createScoreCard(parent: Node, x: number, name: string, color: Color, player: boolean): void {
        const card = this.createNode(`${name}Score`, parent, 250, 72);
        card.setPosition(x, 0);
        const graphics = card.addComponent(Graphics);
        graphics.fillColor = COLORS.panel;
        graphics.roundRect(-125, -36, 250, 72, 20);
        graphics.fill();
        graphics.strokeColor = new Color(color.r, color.g, color.b, 120);
        graphics.lineWidth = 2;
        graphics.roundRect(-124, -35, 248, 70, 19);
        graphics.stroke();
        graphics.fillColor = color;
        graphics.circle(-91, 0, 15);
        graphics.fill();
        const nameLabel = this.createLabel(card, 'Name', name, 17, COLORS.muted, true);
        nameLabel.node.setPosition(-38, 0);
        const score = this.createLabel(card, 'Score', '0', 30, COLORS.text, true);
        score.node.setPosition(83, 0);
        if (player) this.playerScoreLabel = score;
        else this.computerScoreLabel = score;
    }

    private buildResultOverlay(): void {
        this.resultOverlay = this.createNode('ResultOverlay', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.resultOverlay.addComponent(BlockInputEvents);
        this.resultShade = this.resultOverlay.addComponent(Graphics);

        const panel = this.createNode('ResultPanel', this.resultOverlay, 560, 320);
        const graphics = panel.addComponent(Graphics);
        graphics.fillColor = new Color(20, 34, 65, 255);
        graphics.roundRect(-280, -160, 560, 320, 36);
        graphics.fill();
        graphics.strokeColor = new Color(91, 218, 255, 210);
        graphics.lineWidth = 3;
        graphics.roundRect(-278, -158, 556, 316, 34);
        graphics.stroke();

        this.resultTitle = this.createLabel(panel, 'Title', 'YOU WIN!', 52, COLORS.text, true);
        this.resultTitle.node.setPosition(0, 55);

        const again = this.createButton(panel, 'PlayAgain', 'PLAY AGAIN', 330, 76, () => {
            this.tryStartRound();
        }, COLORS.board);
        again.setPosition(0, -70);
        this.resultOverlay.active = false;
    }

    private drawBoard(graphics: Graphics): void {
        graphics.fillColor = new Color(5, 10, 24, 100);
        graphics.roundRect(-BOARD_WIDTH / 2 + 8, -BOARD_HEIGHT / 2 - 12, BOARD_WIDTH - 16, BOARD_HEIGHT, 34);
        graphics.fill();

        graphics.fillColor = COLORS.boardDark;
        graphics.roundRect(-BOARD_WIDTH / 2, -BOARD_HEIGHT / 2, BOARD_WIDTH, BOARD_HEIGHT, 34);
        graphics.fill();
        graphics.strokeColor = COLORS.boardLight;
        graphics.lineWidth = 4;
        graphics.roundRect(-BOARD_WIDTH / 2 + 3, -BOARD_HEIGHT / 2 + 3, BOARD_WIDTH - 6, BOARD_HEIGHT - 6, 31);
        graphics.stroke();

        graphics.fillColor = COLORS.board;
        graphics.roundRect(-GRID_WIDTH / 2 - 19, -GRID_HEIGHT / 2 - 19, GRID_WIDTH + 38, GRID_HEIGHT + 38, 24);
        graphics.fill();

        for (let row = 0; row < 6; row += 1) {
            for (let column = 0; column < 7; column += 1) {
                const x = this.columnX(column);
                const y = this.rowY(row);
                graphics.fillColor = new Color(5, 15, 37, 180);
                graphics.circle(x + 2, y - 4, 37);
                graphics.fill();
                graphics.fillColor = COLORS.hole;
                graphics.circle(x, y, 34);
                graphics.fill();
                graphics.strokeColor = new Color(104, 175, 255, 120);
                graphics.lineWidth = 2;
                graphics.circle(x, y, 34);
                graphics.stroke();
            }
        }

        graphics.fillColor = COLORS.boardDark;
        graphics.roundRect(-BOARD_WIDTH / 2 + 24, -BOARD_HEIGHT / 2 - 20, 92, 22, 9);
        graphics.fill();
        graphics.roundRect(BOARD_WIDTH / 2 - 116, -BOARD_HEIGHT / 2 - 20, 92, 22, 9);
        graphics.fill();
    }

    private drawIndicator(full: boolean): void {
        const graphics = this.indicatorGraphics;
        graphics.clear();
        const fill = full ? COLORS.muted : COLORS.player;
        graphics.fillColor = new Color(fill.r, fill.g, fill.b, 150);
        graphics.circle(0, 12, 22);
        graphics.fill();
        graphics.fillColor = full ? COLORS.danger : COLORS.accent;
        graphics.moveTo(-13, 52);
        graphics.lineTo(13, 52);
        graphics.lineTo(0, 35);
        graphics.close();
        graphics.fill();
    }

    private drawBackground(height: number): void {
        const graphics = this.backgroundGraphics;
        graphics.clear();
        graphics.fillColor = this.gameBackgroundSprite.spriteFrame
            ? new Color(3, 9, 24, 35)
            : COLORS.background;
        graphics.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
        graphics.fill();
    }

    private createPiece(row: number, column: number, piece: CellState.Player | CellState.Computer): Node {
        const node = this.createNode(`Piece_${row}_${column}`, this.pieceLayer, CELL_SIZE, CELL_SIZE);
        const graphics = node.addComponent(Graphics);
        const base = piece === CellState.Player ? COLORS.player : COLORS.computer;
        const light = piece === CellState.Player ? COLORS.playerLight : COLORS.computerLight;

        graphics.fillColor = new Color(0, 0, 0, 90);
        graphics.circle(3, -5, PIECE_RADIUS + 2);
        graphics.fill();
        graphics.fillColor = base;
        graphics.circle(0, 0, PIECE_RADIUS);
        graphics.fill();
        graphics.strokeColor = light;
        graphics.lineWidth = 4;
        graphics.circle(0, 0, PIECE_RADIUS - 3);
        graphics.stroke();
        graphics.fillColor = new Color(255, 255, 255, 105);
        graphics.circle(-10, 11, 8);
        graphics.fill();

        node.setPosition(this.columnX(column), GRID_HEIGHT / 2 + 92);
        this.pieces.set(this.pieceKey(row, column), node);
        return node;
    }

    private dropPiece(column: number, piece: CellState.Player | CellState.Computer): void {
        if (this.phase !== GamePhase.PlayerTurn && this.phase !== GamePhase.ComputerThinking) return;
        const row = this.board.drop(column, piece);
        if (row < 0) {
            if (piece === CellState.Player) this.showFullColumn();
            return;
        }

        const activeRound = this.roundId;
        this.phase = GamePhase.Dropping;
        this.updateTurnUI();
        const node = this.createPiece(row, column, piece);
        const target = new Vec3(this.columnX(column), this.rowY(row), 0);
        const distance = 6 - row;
        const duration = 0.17 + distance * 0.035;
        node.setScale(0.95, 0.95, 1);
        tween(node)
            .to(duration, { position: target }, { easing: 'quadIn' })
            .to(0.07, { scale: new Vec3(1.09, 0.9, 1) })
            .to(0.09, { scale: Vec3.ONE }, { easing: 'backOut' })
            .call(() => {
                if (activeRound !== this.roundId || !node.isValid) return;
                if (piece === CellState.Player) this.feedback.playerDrop();
                else this.feedback.computerDrop();
                this.resolveMove(row, column, piece);
            })
            .start();
    }

    private resolveMove(row: number, column: number, piece: CellState.Player | CellState.Computer): void {
        this.phase = GamePhase.Checking;
        const win = WinChecker.checkFrom(this.board, row, column);
        if (win) {
            this.finishGame(win.winner, win.cells);
            return;
        }
        if (this.board.isFull()) {
            this.finishGame(CellState.Empty, []);
            return;
        }
        if (piece === CellState.Player) {
            this.phase = GamePhase.ComputerThinking;
            this.updateTurnUI();
            const activeRound = this.roundId;
            this.scheduleOnce(() => {
                if (activeRound !== this.roundId || this.phase !== GamePhase.ComputerThinking) return;
                const columnChoice = this.ai.chooseMove(this.board);
                if (columnChoice >= 0) this.dropPiece(columnChoice, CellState.Computer);
            }, 0.45);
        } else {
            this.phase = GamePhase.PlayerTurn;
            this.selectedColumn = this.nearestValidColumn(this.selectedColumn);
            this.updateTurnUI();
            this.updateIndicator();
        }
    }

    private finishGame(winner: CellState, winningCells: readonly CellPosition[]): void {
        this.phase = GamePhase.GameOver;
        this.indicator.active = false;
        if (winner === CellState.Player) {
            this.playerScore += 1;
            this.resultTitle.string = 'YOU WIN!';
            this.resultTitle.color = COLORS.success;
            this.feedback.win();
        } else if (winner === CellState.Computer) {
            this.computerScore += 1;
            this.resultTitle.string = 'CPU WINS';
            this.resultTitle.color = COLORS.computer;
            this.feedback.lose();
        } else {
            this.resultTitle.string = 'DRAW';
            this.resultTitle.color = COLORS.accent;
            this.feedback.draw();
        }
        this.playerScoreLabel.string = String(this.playerScore);
        this.computerScoreLabel.string = String(this.computerScore);
        this.highlightWinningCells(winningCells);
        this.updateTurnUI();
        this.showResultOverlay();
    }

    private highlightWinningCells(cells: readonly CellPosition[]): void {
        for (const cell of cells) {
            const node = this.pieces.get(this.pieceKey(cell.row, cell.column));
            if (!node) continue;
            const ring = this.createGraphics('WinRing', node);
            ring.strokeColor = COLORS.success;
            ring.lineWidth = 5;
            ring.circle(0, 0, PIECE_RADIUS + 5);
            ring.stroke();
            tween(node)
                .repeatForever(tween().to(0.34, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'sineOut' }).to(0.34, { scale: Vec3.ONE }, { easing: 'sineIn' }))
                .start();
        }
    }

    private showResultOverlay(): void {
        this.resultOverlay.active = true;
        this.resultOverlay.setScale(1, 1, 1);
        const panel = this.resultOverlay.getChildByName('ResultPanel')!;
        panel.setScale(0.76, 0.76, 1);
        tween(panel).to(0.3, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }

    private restartRound(): void {
        this.roundId += 1;
        this.unscheduleAllCallbacks();
        for (const piece of this.pieces.values()) {
            Tween.stopAllByTarget(piece);
            if (piece.isValid) piece.destroy();
        }
        this.pieces.clear();
        Tween.stopAllByTarget(this.boardNode);
        this.boardNode.setPosition(0, BOARD_Y);
        this.board.clear();
        this.elapsed = 0;
        this.timerLabel.string = '00:00';
        this.selectedColumn = 3;
        this.resultOverlay.active = false;
        this.phase = GamePhase.PlayerTurn;
        this.indicator.active = true;
        this.updateIndicator();
        this.updateTurnUI();
    }

    private showFullColumn(): void {
        this.feedback.click();
        const base = new Vec3(0, BOARD_Y, 0);
        Tween.stopAllByTarget(this.boardNode);
        tween(this.boardNode)
            .to(0.04, { position: new Vec3(-8, BOARD_Y, 0) })
            .to(0.07, { position: new Vec3(8, BOARD_Y, 0) })
            .to(0.06, { position: base })
            .start();
    }

    private updateTurnUI(): void {
        this.turnCardGraphics.clear();
        this.turnCardGraphics.fillColor = COLORS.panel;
        this.turnCardGraphics.roundRect(-178, -31, 356, 62, 31);
        this.turnCardGraphics.fill();

        this.turnDotGraphics.clear();
        let dot = COLORS.muted;
        let text = 'CHECKING...';
        if (this.phase === GamePhase.PlayerTurn) {
            dot = COLORS.player;
            text = 'YOUR TURN';
        } else if (this.phase === GamePhase.ComputerThinking) {
            dot = COLORS.computer;
            text = 'CPU THINKING...';
        } else if (this.phase === GamePhase.Dropping) {
            text = 'PIECE DROPPING...';
        } else if (this.phase === GamePhase.GameOver) {
            dot = COLORS.accent;
            text = 'ROUND COMPLETE';
        }
        this.turnDotGraphics.fillColor = dot;
        this.turnDotGraphics.circle(0, 0, 10);
        this.turnDotGraphics.fill();
        this.turnLabel.string = text;
        this.indicator.active = this.phase === GamePhase.PlayerTurn;
    }

    private updateIndicator(): void {
        const full = this.board.isColumnFull(this.selectedColumn);
        this.indicator.setPosition(this.columnX(this.selectedColumn), GRID_HEIGHT / 2 + 70);
        this.drawIndicator(full);
    }

    private onPointerMove(event: PointerEvent): void {
        if (this.phase !== GamePhase.PlayerTurn) return;
        const column = this.columnFromPointer(event);
        if (column < 0) return;
        this.selectedColumn = column;
        this.updateIndicator();
    }

    private onPointerEnd(event: PointerEvent): void {
        if (this.phase !== GamePhase.PlayerTurn) return;
        const column = this.columnFromPointer(event);
        if (column < 0) return;
        this.selectedColumn = column;
        if (this.board.isColumnFull(column)) {
            this.updateIndicator();
            this.showFullColumn();
            return;
        }
        this.dropPiece(column, CellState.Player);
    }

    private onPointerCancel(): void {
        if (this.phase === GamePhase.PlayerTurn) this.updateIndicator();
    }

    private columnFromPointer(event: PointerEvent): number {
        const location = event.getUILocation();
        const transform = this.boardNode.getComponent(UITransform)!;
        const local = transform.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
        const column = Math.floor((local.x + GRID_WIDTH / 2) / CELL_SIZE);
        return column >= 0 && column < 7 ? column : -1;
    }

    private nearestValidColumn(start: number): number {
        if (!this.board.isColumnFull(start)) return start;
        return this.board.getValidColumns().sort((a, b) => Math.abs(a - start) - Math.abs(b - start))[0] ?? 3;
    }

    private layout = (): void => {
        const visible = view.getVisibleSize();
        const height = Math.max(MIN_DESIGN_HEIGHT, visible.height);
        this.content.getComponent(UITransform)!.setContentSize(DESIGN_WIDTH, height);
        this.resultOverlay.getComponent(UITransform)!.setContentSize(DESIGN_WIDTH, height);
        this.homeRoot.getComponent(UITransform)!.setContentSize(DESIGN_WIDTH, height);
        this.layoutGameBackground(height);
        this.drawBackground(height);
        this.resultShade.clear();
        this.resultShade.fillColor = new Color(2, 7, 18, 214);
        this.resultShade.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
        this.resultShade.fill();

        this.layoutHomeBackground(height);
        this.homeShade.clear();
        if (!this.homeBackgroundSprite.spriteFrame) {
            this.homeShade.fillColor = COLORS.background;
            this.homeShade.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
            this.homeShade.fill();
        }
        this.homeShade.fillColor = new Color(3, 9, 24, 42);
        this.homeShade.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
        this.homeShade.fill();

        const top = Math.min(height / 2, 720);
        const header = this.content.getChildByName('Header')!;
        header.setPosition(0, top - 88);
        this.content.getChildByName('RestartButton')!.setPosition(278, top - 88);
        this.content.getChildByName('SoundButton')!.setPosition(-278, top - 88);
        this.content.getChildByName('ScoreRow')!.setPosition(0, top - 205);
        this.content.getChildByName('TurnCard')!.setPosition(0, top - 286);
        this.boardNode.setPosition(0, BOARD_Y);
        this.timerLabel.node.setPosition(0, -430);

        const homeBottom = Math.max(-height / 2 + 72, -650);
        this.homeRoot.getChildByName('HomeTitle')!.setPosition(0, top - 128);
        this.homeRoot.getChildByName('TitleAccent')!.setPosition(0, top - 192);
        this.homeRoot.getChildByName('StaminaPanel')!.setPosition(0, homeBottom + 238);
        this.homeStartButton.setPosition(0, homeBottom + 124);
    };

    private layoutGameBackground(height: number): void {
        const frame = this.gameBackgroundSprite?.spriteFrame;
        const transform = this.gameBackgroundNode?.getComponent(UITransform);
        if (!transform) return;
        if (!frame) {
            transform.setContentSize(DESIGN_WIDTH, height);
            this.gameBackgroundNode.setScale(1, 1, 1);
            return;
        }
        const size = frame.originalSize;
        transform.setContentSize(size.width, size.height);
        const coverScale = Math.max(DESIGN_WIDTH / size.width, height / size.height);
        this.gameBackgroundNode.setScale(coverScale, coverScale, 1);
    }

    private layoutHomeBackground(height: number): void {
        const frame = this.homeBackgroundSprite?.spriteFrame;
        const transform = this.homeBackgroundNode?.getComponent(UITransform);
        if (!transform) return;
        if (!frame) {
            transform.setContentSize(DESIGN_WIDTH, height);
            this.homeBackgroundNode.setScale(1, 1, 1);
            return;
        }
        const size = frame.originalSize;
        transform.setContentSize(size.width, size.height);
        const coverScale = Math.max(DESIGN_WIDTH / size.width, height / size.height);
        this.homeBackgroundNode.setScale(coverScale, coverScale, 1);
    }

    private bindLifecycle(): void {
        view.on('canvas-resize', this.layout, this);
        game.on(Game.EVENT_HIDE, this.onHide, this);
        game.on(Game.EVENT_SHOW, this.onShow, this);
    }

    private readonly onHide = (): void => { this.hidden = true; };
    private readonly onShow = (): void => {
        this.hidden = false;
        this.updateStaminaUI();
        this.layout();
    };

    onDestroy(): void {
        this.persistStamina();
        view.targetOff(this);
        game.targetOff(this);
        this.inputLayer?.targetOff(this);
        this.unscheduleAllCallbacks();
    }

    private createNode(name: string, parent: Node, width = 10, height = 10): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform).setContentSize(width, height);
        node.parent = parent;
        return node;
    }

    private createGraphics(name: string, parent: Node): Graphics {
        return this.createNode(name, parent).addComponent(Graphics);
    }

    private createLabel(parent: Node, name: string, text: string, fontSize: number, color: Color, bold: boolean): Label {
        const node = this.createNode(name, parent, 520, Math.max(48, fontSize * 1.5));
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = Math.round(fontSize * 1.24);
        label.color = color;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.overflow = Label.Overflow.SHRINK;
        if (bold) {
            const outline = node.addComponent(LabelOutline);
            outline.color = new Color(3, 9, 24, 155);
            outline.width = Math.max(1, Math.round(fontSize / 18));
        }
        return label;
    }

    private createButton(
        parent: Node,
        name: string,
        text: string,
        width: number,
        height: number,
        onClick: () => void,
        fill: Color = COLORS.panelLight,
    ): Node {
        const button = this.createNode(name, parent, width, height);
        const graphics = button.addComponent(Graphics);
        const draw = (pressed: boolean): void => {
            graphics.clear();
            const adjusted = pressed ? new Color(fill.r * 0.8, fill.g * 0.8, fill.b * 0.8, 255) : fill;
            graphics.fillColor = adjusted;
            graphics.roundRect(-width / 2, -height / 2, width, height, height / 2);
            graphics.fill();
            graphics.strokeColor = new Color(106, 202, 255, pressed ? 100 : 165);
            graphics.lineWidth = 2;
            graphics.roundRect(-width / 2 + 1, -height / 2 + 1, width - 2, height - 2, height / 2 - 1);
            graphics.stroke();
        };
        draw(false);
        const label = this.createLabel(button, 'Label', text, height >= 70 ? 20 : 15, COLORS.text, true);
        label.node.getComponent(UITransform)!.setContentSize(width - 18, height - 8);
        button.on(Node.EventType.TOUCH_START, () => { button.setScale(0.96, 0.96, 1); draw(true); }, this);
        button.on(Node.EventType.TOUCH_CANCEL, () => { button.setScale(1, 1, 1); draw(false); }, this);
        button.on(Node.EventType.TOUCH_END, () => { button.setScale(1, 1, 1); draw(false); onClick(); }, this);
        return button;
    }

    private columnX(column: number): number { return (column - 3) * CELL_SIZE; }
    private rowY(row: number): number { return -GRID_HEIGHT / 2 + CELL_SIZE / 2 + row * CELL_SIZE; }
    private pieceKey(row: number, column: number): string { return `${row}:${column}`; }

    private formatTimer(seconds: number): string {
        const total = Math.floor(seconds);
        const minuteValue = Math.floor(total / 60);
        const secondValue = total % 60;
        const minutes = minuteValue < 10 ? `0${minuteValue}` : String(minuteValue);
        const remainder = secondValue < 10 ? `0${secondValue}` : String(secondValue);
        return `${minutes}:${remainder}`;
    }
}
