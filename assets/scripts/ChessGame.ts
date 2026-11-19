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
    Mask,
    Node,
    ResolutionPolicy,
    ScrollView,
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
import { LEVELS, LevelConfig, LevelProgress } from './core/LevelProgress';
import { Feedback } from './platform/Feedback';

const { ccclass } = _decorator;

const DESIGN_WIDTH = 720;
const MIN_DESIGN_HEIGHT = 1280;
const CELL_SIZE = 82;
const GRID_WIDTH = CELL_SIZE * 7;
const GRID_HEIGHT = CELL_SIZE * 6;
const BOARD_WIDTH = 664;
const BOARD_HEIGHT = 590;
const BOARD_Y = -35;
const PIECE_RADIUS = 32;
const STAMINA_STORAGE_KEY = 'connect-four-stamina-v1';
const LEVEL_STORAGE_KEY = 'connect-four-levels-v1';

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
    private ai = new ComputerAI(5);
    private readonly feedback = new Feedback();
    private readonly pieces = new Map<string, Node>();

    private phase = GamePhase.Initializing;
    private roundId = 0;
    private elapsed = 0;
    private playerScore = 0;
    private computerScore = 0;
    private hidden = false;
    private paused = false;
    private selectedColumn = 3;
    private stamina = new StaminaSystem();
    private staminaUiAccumulator = 0;
    private progress = new LevelProgress();
    private currentLevel: LevelConfig | null = null;
    private nextLevel: LevelConfig | null = null;
    private levelRoot!: Node;
    private levelScroll!: ScrollView;
    private levelContent!: Node;
    private levelStaminaLabel!: Label;
    private levelProgressLabel!: Label;
    private campaignInfo!: Label;
    private resultActionLabel!: Label;
    private resultDetail!: Label;
    private resultBackButton!: Node;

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
    private pauseButton!: Node;
    private pauseOverlay!: Node;
    private pauseShade!: Graphics;
    private pauseSoundLabel!: Label;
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
        this.loadProgress();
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
        if (this.hidden || this.paused || this.phase === GamePhase.GameOver || this.phase === GamePhase.Initializing || this.phase === GamePhase.MainMenu) return;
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

        const header = this.createNode('Header', this.content, 400, 72);
        const title = this.createLabel(header, 'Title', 'CONNECT FOUR', 38, COLORS.text, true);
        title.node.getComponent(UITransform)!.setContentSize(400, 72);
        title.node.setPosition(0, 0);

        const pauseButton = this.createButton(this.content, 'PauseButton', '', 64, 64, () => {
            this.openPause();
        });
        const pauseIcon = this.createGraphics('Icon', pauseButton);
        pauseIcon.fillColor = COLORS.text;
        pauseIcon.roundRect(-14, -13, 10, 26, 3);
        pauseIcon.fill();
        pauseIcon.roundRect(4, -13, 10, 26, 3);
        pauseIcon.fill();
        pauseButton.setPosition(0, 0);
        this.pauseButton = pauseButton;

        const timerCard = this.createNode('TimerCard', this.content, 136, 60);
        const timerBackground = timerCard.addComponent(Graphics);
        timerBackground.fillColor = new Color(10, 22, 50, 225);
        timerBackground.roundRect(-68, -30, 136, 60, 24);
        timerBackground.fill();
        timerBackground.strokeColor = new Color(COLORS.accent.r, COLORS.accent.g, COLORS.accent.b, 125);
        timerBackground.lineWidth = 2;
        timerBackground.roundRect(-67, -29, 134, 58, 23);
        timerBackground.stroke();
        const clockIcon = this.createGraphics('ClockIcon', timerCard);
        clockIcon.strokeColor = COLORS.accent;
        clockIcon.lineWidth = 3;
        clockIcon.circle(-40, 0, 11);
        clockIcon.stroke();
        clockIcon.moveTo(-40, 0);
        clockIcon.lineTo(-40, 7);
        clockIcon.moveTo(-40, 0);
        clockIcon.lineTo(-34, -4);
        clockIcon.stroke();
        this.timerLabel = this.createLabel(timerCard, 'Timer', '00:00', 20, COLORS.text, true);
        this.timerLabel.node.getComponent(UITransform)!.setContentSize(80, 42);
        this.timerLabel.node.setPosition(22, 0);

        const scoreRow = this.createNode('ScoreRow', this.content, BOARD_WIDTH, 84);
        this.createScoreCard(scoreRow, -170, 'YOU', COLORS.player, true);
        this.createScoreCard(scoreRow, 170, 'CPU', COLORS.computer, false);
        this.campaignInfo = this.createLabel(this.content, 'CampaignInfo', '', 25, COLORS.accent, true);
        this.campaignInfo.node.getComponent(UITransform)!.setContentSize(BOARD_WIDTH, 84);
        this.campaignInfo.node.active = false;

        const turnCard = this.createNode('TurnCard', this.content, 344, 64);
        this.turnCardGraphics = turnCard.addComponent(Graphics);
        this.turnDotGraphics = this.createGraphics('TurnDot', turnCard);
        this.turnDotGraphics.node.setPosition(-128, 0);
        this.turnLabel = this.createLabel(turnCard, 'TurnLabel', '', 21, COLORS.text, true);
        this.turnLabel.node.getComponent(UITransform)!.setContentSize(275, 54);
        this.turnLabel.node.setPosition(14, 0);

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

        this.buildResultOverlay();
        this.buildHomePage();
        this.buildLevelPage();
        this.buildPauseOverlay();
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

        const actionDock = this.createNode('HomeActionDock', this.homeRoot, 500, 342);
        const dockBackground = actionDock.addComponent(Graphics);
        dockBackground.fillColor = new Color(3, 12, 31, 218);
        dockBackground.roundRect(-250, -171, 500, 342, 40);
        dockBackground.fill();
        dockBackground.strokeColor = new Color(COLORS.accent.r, COLORS.accent.g, COLORS.accent.b, 72);
        dockBackground.lineWidth = 2;
        dockBackground.roundRect(-249, -170, 498, 340, 39);
        dockBackground.stroke();

        const staminaPanel = this.createNode('StaminaPanel', this.homeRoot, 430, 82);
        const staminaBackground = staminaPanel.addComponent(Graphics);
        staminaBackground.fillColor = new Color(13, 30, 64, 235);
        staminaBackground.roundRect(-215, -41, 430, 82, 26);
        staminaBackground.fill();
        staminaBackground.strokeColor = new Color(86, 226, 255, 120);
        staminaBackground.lineWidth = 2;
        staminaBackground.roundRect(-214, -40, 428, 80, 25);
        staminaBackground.stroke();
        const staminaIcon = this.createGraphics('StaminaIcon', staminaPanel);
        staminaIcon.fillColor = COLORS.computer;
        staminaIcon.moveTo(-176, 22);
        staminaIcon.lineTo(-153, 22);
        staminaIcon.lineTo(-165, 2);
        staminaIcon.lineTo(-146, 2);
        staminaIcon.lineTo(-178, -28);
        staminaIcon.lineTo(-167, -7);
        staminaIcon.lineTo(-186, -7);
        staminaIcon.close();
        staminaIcon.fill();
        this.homeStaminaLabel = this.createLabel(staminaPanel, 'StaminaValue', '', 25, COLORS.text, true);
        this.homeStaminaLabel.node.getComponent(UITransform)!.setContentSize(310, 40);
        this.homeStaminaLabel.node.setPosition(28, 15);
        this.homeRecoveryLabel = this.createLabel(staminaPanel, 'RecoveryTimer', '', 15, COLORS.accent, false);
        this.homeRecoveryLabel.node.getComponent(UITransform)!.setContentSize(310, 28);
        this.homeRecoveryLabel.node.setPosition(28, -19);

        this.homeStartButton = this.createButton(this.homeRoot, 'StartGameButton', '', 430, 88, () => {
            this.tryStartRound(null);
        });
        this.homeStartButton.addComponent(UIOpacity);

        this.createButton(this.homeRoot, 'LevelsButton', 'PLAY LEVELS', 430, 88, () => {
            this.feedback.click();
            this.showLevels();
        }, COLORS.board);

        const startGlow = this.createGraphics('StartGlow', this.homeRoot.getChildByName('LevelsButton')!);
        startGlow.strokeColor = new Color(COLORS.accent.r, COLORS.accent.g, COLORS.accent.b, 100);
        startGlow.lineWidth = 4;
        startGlow.roundRect(-222, -50, 444, 100, 50);
        startGlow.stroke();

        title.node.setPosition(0, 0);
        titleAccent.node.setPosition(0, 0);
        actionDock.setPosition(0, 0);
        staminaPanel.setPosition(0, 0);
        this.updateStaminaUI();
    }

    private buildLevelPage(): void {
        this.levelRoot = this.createNode('LevelPage', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.levelRoot.addComponent(BlockInputEvents);
        this.levelRoot.addComponent(Graphics);
        const back = this.createButton(this.levelRoot, 'Back', '<', 64, 64, () => this.showHome());
        back.getChildByName('Label')!.getComponent(Label)!.fontSize = 30;
        this.createLabel(this.levelRoot, 'Title', 'LEVELS', 38, COLORS.text, true);
        this.levelProgressLabel = this.createLabel(this.levelRoot, 'Progress', '', 20, COLORS.accent, true);
        this.levelProgressLabel.node.getComponent(UITransform)!.setContentSize(300, 50);
        this.levelStaminaLabel = this.createLabel(this.levelRoot, 'Stamina', '', 20, COLORS.computer, true);
        this.levelStaminaLabel.node.getComponent(UITransform)!.setContentSize(340, 50);

        const scrollNode = this.createNode('LevelScroll', this.levelRoot, BOARD_WIDTH, 960);
        this.levelScroll = scrollNode.addComponent(ScrollView);
        this.levelScroll.horizontal = false;
        this.levelScroll.vertical = true;
        this.levelScroll.cancelInnerEvents = true;
        this.levelScroll.elastic = true;
        this.levelScroll.brake = 0.7;
        const viewport = this.createNode('Viewport', scrollNode, BOARD_WIDTH, 960);
        viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        this.levelContent = this.createNode('Content', viewport, BOARD_WIDTH, LEVELS.length * 152 + 24);
        this.levelContent.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
        this.levelScroll.content = this.levelContent;
        this.levelRoot.active = false;
    }

    private showLevels(): void {
        this.showHome();
        this.homeRoot.active = false;
        this.levelRoot.active = true;
        this.refreshLevelRows();
        this.layout();
        this.levelScroll.stopAutoScroll();
        // Keep the next challenge visible while retaining the complete continuous list.
        const offset = Math.min(1, Math.max(0, (this.progress.recommendedId - 2) / 9));
        this.levelScroll.scrollToPercentVertical(1 - offset, 0);
    }

    private refreshLevelRows(): void {
        for (const child of [...this.levelContent.children]) {
            child.removeFromParent();
            child.destroy();
        }
        this.levelProgressLabel.string = `${this.progress.completedCount} / ${LEVELS.length} CLEARED`;
        for (const level of LEVELS) {
            const unlocked = this.progress.isUnlocked(level.id);
            const completed = this.progress.isCompleted(level.id);
            const recommended = level.id === this.progress.recommendedId && !completed;
            const row = this.createNode(`Level_${level.id}`, this.levelContent, BOARD_WIDTH, 136);
            row.setPosition(0, -80 - (level.id - 1) * 152);
            const graphics = row.addComponent(Graphics);
            graphics.fillColor = recommended ? new Color(24, 55, 102, 255) : COLORS.panel;
            graphics.roundRect(-332, -68, 664, 136, 26);
            graphics.fill();
            graphics.strokeColor = recommended ? COLORS.accent : new Color(79, 118, 177, 90);
            graphics.lineWidth = recommended ? 3 : 2;
            graphics.roundRect(-330, -66, 660, 132, 24);
            graphics.stroke();
            const statusColor = completed ? COLORS.success : unlocked ? COLORS.accent : COLORS.muted;
            graphics.fillColor = completed ? new Color(25, 66, 65) : COLORS.panelLight;
            graphics.circle(-275, 0, 34);
            graphics.fill();
            const number = this.createLabel(row, 'Number', String(level.id), 30, statusColor, true);
            number.node.setPosition(-275, 0);
            number.node.getComponent(UITransform)!.setContentSize(64, 64);
            const name = this.createLabel(row, 'Name', level.name, 25, unlocked ? COLORS.text : COLORS.muted, true);
            name.horizontalAlign = HorizontalTextAlignment.LEFT;
            name.node.getComponent(UITransform)!.setContentSize(335, 48);
            name.node.setPosition(-58, 23);
            const detail = this.createLabel(row, 'Detail', `${level.difficulty}  /  ${level.computerFirst ? 'CPU' : 'YOU'} FIRST`, 17, COLORS.muted, false);
            detail.horizontalAlign = HorizontalTextAlignment.LEFT;
            detail.node.getComponent(UITransform)!.setContentSize(335, 40);
            detail.node.setPosition(-58, -23);
            if (unlocked) {
                const play = this.createButton(row, 'Play', completed ? 'REPLAY' : 'PLAY -2', 144, 68, () => this.tryStartRound(level), recommended ? COLORS.board : COLORS.panelLight);
                play.setPosition(232, 0);
            } else {
                const lock = this.createGraphics('Lock', row);
                lock.node.setPosition(232, 4);
                lock.strokeColor = COLORS.muted;
                lock.lineWidth = 4;
                lock.roundRect(-12, 0, 24, 24, 12);
                lock.stroke();
                lock.fillColor = COLORS.muted;
                lock.roundRect(-20, -20, 40, 30, 7);
                lock.fill();
            }
        }
    }

    private loadProgress(): void {
        try {
            this.progress = new LevelProgress(JSON.parse(sys.localStorage.getItem(LEVEL_STORAGE_KEY) || '[]'));
        } catch {
            this.progress = new LevelProgress();
        }
    }

    private saveProgress(): void {
        try {
            sys.localStorage.setItem(LEVEL_STORAGE_KEY, JSON.stringify(this.progress.toSnapshot()));
        } catch (error) {
            console.warn('[Levels] Progress could not be saved.', error);
        }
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
        this.paused = false;
        this.pauseOverlay.active = false;
        this.resultOverlay.active = false;
        this.indicator.active = false;
        this.homeRoot.active = true;
        this.levelRoot.active = false;
        this.currentLevel = null;
        this.updateStaminaUI();
    }

    private tryStartRound(level: LevelConfig | null = this.currentLevel): void {
        if (level && !this.progress.isUnlocked(level.id)) return;
        const now = Date.now();
        if (!this.stamina.spend(ROUND_STAMINA_COST, now)) {
            this.feedback.click();
            if (level) this.showLevels();
            else this.showHome();
            return;
        }
        this.currentLevel = level;
        this.nextLevel = null;
        this.ai = new ComputerAI(level ? level.depth : 5);
        this.content.getChildByName('ScoreRow')!.active = !level;
        this.campaignInfo.node.active = !!level;
        this.campaignInfo.string = level ? `LEVEL ${level.id}  ·  ${level.name}` : '';
        this.paused = false;
        this.pauseOverlay.active = false;
        this.persistStamina();
        this.updateStaminaUI(now);
        this.feedback.click();
        this.homeRoot.active = false;
        this.levelRoot.active = false;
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
        startLabel.string = canStart ? `QUICK MATCH  -${ROUND_STAMINA_COST}` : 'NOT ENOUGH STAMINA';
        startLabel.color = canStart ? COLORS.text : COLORS.muted;
        this.homeStartButton.getComponent(UIOpacity)!.opacity = canStart ? 255 : 125;
        if (this.levelStaminaLabel) {
            this.levelStaminaLabel.string = canStart ? `STAMINA  ${value}/${MAX_STAMINA}   ·   -2 / PLAY` : `NEED 2  ·  ${this.homeRecoveryLabel.string}`;
            this.levelStaminaLabel.color = canStart ? COLORS.computer : COLORS.danger;
        }
    }

    private createScoreCard(parent: Node, x: number, name: string, color: Color, player: boolean): void {
        const card = this.createNode(`${name}Score`, parent, 324, 84);
        card.setPosition(x, 0);
        const graphics = card.addComponent(Graphics);
        graphics.fillColor = new Color(12, 26, 58, 235);
        graphics.roundRect(-162, -42, 324, 84, 24);
        graphics.fill();
        graphics.strokeColor = new Color(color.r, color.g, color.b, 120);
        graphics.lineWidth = 2;
        graphics.roundRect(-161, -41, 322, 82, 23);
        graphics.stroke();
        graphics.fillColor = new Color(color.r, color.g, color.b, 38);
        graphics.roundRect(-161, -41, 92, 82, 23);
        graphics.fill();
        graphics.fillColor = color;
        graphics.circle(-116, 0, 18);
        graphics.fill();
        graphics.strokeColor = player ? COLORS.playerLight : COLORS.computerLight;
        graphics.lineWidth = 3;
        graphics.circle(-116, 0, 14);
        graphics.stroke();
        const nameLabel = this.createLabel(card, 'Name', name, 16, COLORS.muted, true);
        nameLabel.node.getComponent(UITransform)!.setContentSize(110, 44);
        nameLabel.node.setPosition(-28, 0);
        const score = this.createLabel(card, 'Score', '0', 34, COLORS.text, true);
        score.node.getComponent(UITransform)!.setContentSize(68, 58);
        score.node.setPosition(122, 0);
        if (player) this.playerScoreLabel = score;
        else this.computerScoreLabel = score;
    }

    private buildResultOverlay(): void {
        this.resultOverlay = this.createNode('ResultOverlay', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.resultOverlay.addComponent(BlockInputEvents);
        this.resultShade = this.resultOverlay.addComponent(Graphics);

        const panel = this.createNode('ResultPanel', this.resultOverlay, 520, 400);
        const graphics = panel.addComponent(Graphics);
        graphics.fillColor = new Color(12, 26, 58, 252);
        graphics.roundRect(-260, -200, 520, 400, 40);
        graphics.fill();
        graphics.strokeColor = new Color(91, 218, 255, 210);
        graphics.lineWidth = 3;
        graphics.roundRect(-258, -198, 516, 396, 38);
        graphics.stroke();

        this.resultTitle = this.createLabel(panel, 'Title', 'YOU WIN!', 52, COLORS.text, true);
        this.resultTitle.node.setPosition(0, 122);
        this.resultDetail = this.createLabel(panel, 'Detail', '', 22, COLORS.muted, false);
        this.resultDetail.node.setPosition(0, 59);

        const again = this.createButton(panel, 'PlayAgain', 'PLAY AGAIN', 330, 76, () => {
            this.tryStartRound(this.nextLevel || this.currentLevel);
        }, COLORS.board);
        again.setPosition(0, -24);
        this.resultActionLabel = again.getChildByName('Label')!.getComponent(Label)!;
        this.resultBackButton = this.createButton(panel, 'Back', 'LEVELS', 330, 68, () => {
            if (this.currentLevel) this.showLevels();
            else this.showHome();
        });
        this.resultBackButton.setPosition(0, -120);
        this.resultOverlay.active = false;
    }

    private buildPauseOverlay(): void {
        this.pauseOverlay = this.createNode('PauseOverlay', this.content, DESIGN_WIDTH, MIN_DESIGN_HEIGHT);
        this.pauseOverlay.addComponent(BlockInputEvents);
        this.pauseShade = this.pauseOverlay.addComponent(Graphics);

        const panel = this.createNode('PausePanel', this.pauseOverlay, 520, 470);
        const graphics = panel.addComponent(Graphics);
        graphics.fillColor = new Color(12, 26, 58, 252);
        graphics.roundRect(-260, -235, 520, 470, 40);
        graphics.fill();
        graphics.strokeColor = new Color(91, 218, 255, 210);
        graphics.lineWidth = 3;
        graphics.roundRect(-258, -233, 516, 466, 38);
        graphics.stroke();

        const title = this.createLabel(panel, 'Title', 'PAUSED', 48, COLORS.text, true);
        title.node.setPosition(0, 174);

        const divider = this.createGraphics('Divider', panel);
        divider.strokeColor = new Color(91, 218, 255, 70);
        divider.lineWidth = 2;
        divider.moveTo(-200, 120);
        divider.lineTo(200, 120);
        divider.stroke();

        const resume = this.createButton(panel, 'Resume', 'RESUME', 400, 76, () => {
            this.closePause();
        }, COLORS.board);
        resume.setPosition(0, 70);

        const restart = this.createButton(panel, 'PauseRestart', 'RESTART', 190, 72, () => {
            this.closePause();
            this.tryStartRound();
        });
        restart.setPosition(-105, -25);

        const sound = this.createButton(panel, 'PauseSound', this.soundLabelText(), 190, 72, () => {
            const enabled = this.feedback.toggle();
            this.pauseSoundLabel.string = this.soundLabelText(enabled);
        });
        sound.setPosition(105, -25);
        this.pauseSoundLabel = sound.getChildByName('Label')!.getComponent(Label)!;

        const home = this.createButton(panel, 'PauseHome', 'BACK TO HOME', 400, 76, () => {
            this.closePause();
            this.showHome();
        });
        home.setPosition(0, -125);

        this.pauseOverlay.active = false;
    }

    private soundLabelText(enabled = this.feedback.enabled): string {
        return enabled ? 'SOUND  ON' : 'SOUND OFF';
    }

    private openPause(): void {
        this.paused = true;
        this.pauseSoundLabel.string = this.soundLabelText();
        this.pauseOverlay.active = true;
        this.pauseOverlay.setScale(1, 1, 1);
        const panel = this.pauseOverlay.getChildByName('PausePanel')!;
        panel.setScale(0.76, 0.76, 1);
        tween(panel).to(0.3, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
        this.feedback.click();
    }

    private closePause(): void {
        this.paused = false;
        this.pauseOverlay.active = false;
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
            this.scheduleComputerMove();
        } else {
            this.phase = GamePhase.PlayerTurn;
            this.selectedColumn = this.nearestValidColumn(this.selectedColumn);
            this.updateTurnUI();
            this.updateIndicator();
        }
    }

    private scheduleComputerMove(): void {
        const activeRound = this.roundId;
        this.scheduleOnce(() => {
            if (activeRound !== this.roundId || this.phase !== GamePhase.ComputerThinking) return;
            if (this.paused) {
                this.scheduleComputerMove();
                return;
            }
            const columnChoice = this.ai.chooseMove(this.board);
            if (columnChoice >= 0) this.dropPiece(columnChoice, CellState.Computer);
        }, 0.45);
    }

    private finishGame(winner: CellState, winningCells: readonly CellPosition[]): void {
        this.phase = GamePhase.GameOver;
        this.indicator.active = false;
        this.nextLevel = null;
        const level = this.currentLevel;
        if (level && winner === CellState.Player) {
            this.progress.complete(level.id);
            this.saveProgress();
            this.nextLevel = LEVELS[level.id] || null;
        }
        this.resultActionLabel.string = level
            ? this.nextLevel ? 'NEXT LEVEL  -2' : 'RETRY  -2'
            : 'PLAY AGAIN  -2';
        if (level && winner === CellState.Player && !this.nextLevel) this.resultActionLabel.string = 'PLAY AGAIN  -2';
        this.resultDetail.string = level
            ? winner === CellState.Player
                ? this.progress.completedCount === LEVELS.length ? 'ALL 10 LEVELS CLEARED!' : `LEVEL ${level.id} CLEARED`
                : `LEVEL ${level.id}  ·  ${winner === CellState.Empty ? 'TRY AGAIN' : 'GIVE IT ANOTHER GO'}`
            : 'QUICK MATCH';
        this.resultDetail.node.getComponent(UITransform)!.setContentSize(480, 48);
        this.resultBackButton.getChildByName('Label')!.getComponent(Label)!.string = level ? 'LEVEL SELECT' : 'BACK TO HOME';
        if (winner === CellState.Player) {
            if (!level) this.playerScore += 1;
            this.resultTitle.string = 'YOU WIN!';
            this.resultTitle.color = COLORS.success;
            this.feedback.win();
        } else if (winner === CellState.Computer) {
            if (!level) this.computerScore += 1;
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
        this.phase = this.currentLevel?.computerFirst ? GamePhase.ComputerThinking : GamePhase.PlayerTurn;
        this.indicator.active = this.phase === GamePhase.PlayerTurn;
        this.updateIndicator();
        this.updateTurnUI();
        if (this.phase === GamePhase.ComputerThinking) this.scheduleComputerMove();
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
        this.pauseOverlay.getComponent(UITransform)!.setContentSize(DESIGN_WIDTH, height);
        this.layoutGameBackground(height);
        this.drawBackground(height);
        this.resultShade.clear();
        this.resultShade.fillColor = new Color(2, 7, 18, 214);
        this.resultShade.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
        this.resultShade.fill();

        this.pauseShade.clear();
        this.pauseShade.fillColor = new Color(2, 7, 18, 200);
        this.pauseShade.rect(-DESIGN_WIDTH / 2, -height / 2, DESIGN_WIDTH, height);
        this.pauseShade.fill();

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
        header.setPosition(0, top - 96);
        this.pauseButton.setPosition(-300, top - 96);
        this.content.getChildByName('ScoreRow')!.setPosition(0, top - 178);
        this.campaignInfo.node.setPosition(0, top - 178);
        this.content.getChildByName('TurnCard')!.setPosition(0, top - 276);
        this.boardNode.setPosition(0, BOARD_Y);
        this.content.getChildByName('TimerCard')!.setPosition(0, -420);

        const homeBottom = Math.max(-height / 2 + 72, -650);
        this.homeRoot.getChildByName('HomeTitle')!.setPosition(0, top - 128);
        this.homeRoot.getChildByName('TitleAccent')!.setPosition(0, top - 192);
        this.homeRoot.getChildByName('HomeActionDock')!.setPosition(0, homeBottom + 171);
        this.homeRoot.getChildByName('StaminaPanel')!.setPosition(0, homeBottom + 276);
        this.homeRoot.getChildByName('LevelsButton')!.setPosition(0, homeBottom + 172);
        this.homeStartButton.setPosition(0, homeBottom + 66);

        this.levelRoot.getComponent(UITransform)!.setContentSize(DESIGN_WIDTH, height);
        const levelBackground = this.levelRoot.getComponent(Graphics)!;
        levelBackground.clear();
        levelBackground.fillColor = COLORS.background;
        levelBackground.rect(-360, -height / 2, 720, height);
        levelBackground.fill();
        this.levelRoot.getChildByName('Back')!.setPosition(-300, height / 2 - 76);
        this.levelRoot.getChildByName('Title')!.setPosition(0, height / 2 - 76);
        this.levelProgressLabel.node.setPosition(-177, height / 2 - 150);
        this.levelStaminaLabel.node.setPosition(154, height / 2 - 150);
        const listHeight = height - 230;
        this.levelScroll.node.getComponent(UITransform)!.setContentSize(BOARD_WIDTH, listHeight);
        this.levelScroll.node.setPosition(0, -75);
        this.levelScroll.node.getChildByName('Viewport')!.getComponent(UITransform)!.setContentSize(BOARD_WIDTH, listHeight);
        this.levelContent.setPosition(0, listHeight / 2);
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
        let startX = 0;
        let startY = 0;
        let cancelled = false;
        button.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            const point = event.getUILocation();
            startX = point.x;
            startY = point.y;
            cancelled = false;
            button.setScale(0.96, 0.96, 1);
            draw(true);
        }, this);
        button.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            const point = event.getUILocation();
            if (Math.abs(point.x - startX) + Math.abs(point.y - startY) > 12) cancelled = true;
        }, this);
        button.on(Node.EventType.TOUCH_CANCEL, () => { cancelled = true; button.setScale(1, 1, 1); draw(false); }, this);
        button.on(Node.EventType.TOUCH_END, () => { button.setScale(1, 1, 1); draw(false); if (!cancelled) onClick(); }, this);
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
