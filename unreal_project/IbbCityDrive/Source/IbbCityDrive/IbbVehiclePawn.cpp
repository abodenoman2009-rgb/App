#include "IbbVehiclePawn.h"
#include "Camera/CameraComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "ChaosWheeledVehicleMovementComponent.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Net/UnrealNetwork.h"

AIbbVehiclePawn::AIbbVehiclePawn()
{
    PrimaryActorTick.bCanEverTick = true;
    bReplicates = true;
    SetReplicateMovement(true);

    ChaseSpringArm = CreateDefaultSubobject<USpringArmComponent>(TEXT("ChaseSpringArm"));
    ChaseSpringArm->SetupAttachment(RootComponent);
    ChaseSpringArm->TargetArmLength = 740.0f;
    ChaseSpringArm->SocketOffset = FVector(0.0f, 0.0f, 220.0f);
    ChaseSpringArm->bEnableCameraLag = true;
    ChaseSpringArm->CameraLagSpeed = 6.5f;
    ChaseSpringArm->bEnableCameraRotationLag = true;
    ChaseSpringArm->CameraRotationLagSpeed = 5.0f;

    ChaseCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("ChaseCamera"));
    ChaseCamera->SetupAttachment(ChaseSpringArm, USpringArmComponent::SocketName);

    CockpitCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("CockpitCamera"));
    CockpitCamera->SetupAttachment(GetMesh());
    CockpitCamera->SetRelativeLocation(FVector(35.0f, -38.0f, 148.0f));
    CockpitCamera->SetActive(false);
}

void AIbbVehiclePawn::BeginPlay()
{
    Super::BeginPlay();

    if (APlayerController* PC = Cast<APlayerController>(GetController()))
    {
        if (UEnhancedInputLocalPlayerSubsystem* Sub = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(PC->GetLocalPlayer()))
        {
            if (DrivingMappingContext)
            {
                Sub->AddMappingContext(DrivingMappingContext, 0);
            }
        }
    }

    if (GetMesh())
    {
        GetMesh()->OnComponentHit.AddDynamic(this, &AIbbVehiclePawn::OnChassisHit);
    }
}

void AIbbVehiclePawn::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    const float SpeedKmh = GetSpeedKmh();
    if (HasAuthority() && FuelPercent > 0.0f && SpeedKmh > 1.0f)
    {
        const float BurnPerSec = (0.015f + (SpeedKmh / 160.0f) * 0.08f) * (93.0f / FMath::Max(35.0f, FuelCapacityLiters));
        FuelPercent = FMath::Clamp(FuelPercent - BurnPerSec * DeltaSeconds, 0.0f, 100.0f);
        if (FuelPercent <= 0.0f)
        {
            if (auto* MoveComp = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
            {
                MoveComp->SetThrottleInput(0.0f);
            }
        }
    }
}

void AIbbVehiclePawn::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);

    if (UEnhancedInputComponent* EIC = Cast<UEnhancedInputComponent>(PlayerInputComponent))
    {
        if (ThrottleAction) EIC->BindAction(ThrottleAction, ETriggerEvent::Triggered, this, &AIbbVehiclePawn::ApplyThrottle);
        if (BrakeAction) EIC->BindAction(BrakeAction, ETriggerEvent::Triggered, this, &AIbbVehiclePawn::ApplyBrake);
        if (SteeringAction) EIC->BindAction(SteeringAction, ETriggerEvent::Triggered, this, &AIbbVehiclePawn::ApplySteering);
        if (HandbrakeAction)
        {
            EIC->BindAction(HandbrakeAction, ETriggerEvent::Started, this, &AIbbVehiclePawn::StartHandbrake);
            EIC->BindAction(HandbrakeAction, ETriggerEvent::Completed, this, &AIbbVehiclePawn::StopHandbrake);
        }
    }
}

void AIbbVehiclePawn::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AIbbVehiclePawn, FuelPercent);
    DOREPLIFETIME(AIbbVehiclePawn, DamagePercent);
    DOREPLIFETIME(AIbbVehiclePawn, bHeadlightsOn);
    DOREPLIFETIME(AIbbVehiclePawn, FuelCapacityLiters);
}

void AIbbVehiclePawn::ApplyThrottle(const FInputActionValue& Value)
{
    if (auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        Move->SetThrottleInput(FuelPercent > 0.05f ? Value.Get<float>() : 0.0f);
    }
}

void AIbbVehiclePawn::ApplyBrake(const FInputActionValue& Value)
{
    if (auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        Move->SetBrakeInput(Value.Get<float>());
    }
}

void AIbbVehiclePawn::ApplySteering(const FInputActionValue& Value)
{
    if (auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        Move->SetSteeringInput(Value.Get<float>());
    }
}

void AIbbVehiclePawn::StartHandbrake()
{
    if (auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        Move->SetHandbrakeInput(true);
    }
}

void AIbbVehiclePawn::StopHandbrake()
{
    if (auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        Move->SetHandbrakeInput(false);
    }
}

void AIbbVehiclePawn::CycleCameraMode()
{
    const uint8 Next = (static_cast<uint8>(CameraMode) + 1) % 5;
    CameraMode = static_cast<EIbbCameraMode>(Next);

    const bool bInside = (CameraMode == EIbbCameraMode::Cockpit || CameraMode == EIbbCameraMode::Driver);
    ChaseCamera->SetActive(!bInside);
    CockpitCamera->SetActive(bInside);

    if (CameraMode == EIbbCameraMode::Side)
    {
        ChaseSpringArm->SetRelativeRotation(FRotator(-8.0f, 90.0f, 0.0f));
    }
    else
    {
        ChaseSpringArm->SetRelativeRotation(FRotator(-12.0f, 0.0f, 0.0f));
    }
}

void AIbbVehiclePawn::ToggleHeadlights()
{
    bHeadlightsOn = !bHeadlightsOn;
}

void AIbbVehiclePawn::RefuelAndRepair()
{
    if (HasAuthority())
    {
        FuelPercent = 100.0f;
        DamagePercent = 0.0f;
    }
}

float AIbbVehiclePawn::GetSpeedKmh() const
{
    if (const auto* Move = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovement()))
    {
        return FMath::Abs(Move->GetForwardSpeed()) * 0.036f;
    }
    return 0.0f;
}

void AIbbVehiclePawn::OnChassisHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp,
    FVector NormalImpulse, const FHitResult& Hit)
{
    const float ImpactSpeedMs = NormalImpulse.Size() / 150000.0f;
    if (ImpactSpeedMs > 2.2f)
    {
        if (HasAuthority())
        {
            DamagePercent = FMath::Clamp(DamagePercent + ImpactSpeedMs * 1.4f, 0.0f, 100.0f);
        }
        else
        {
            ServerValidateVehicleHit(ImpactSpeedMs);
        }
    }
}

bool AIbbVehiclePawn::ServerValidateVehicleHit_Validate(float ImpactSpeedMs)
{
    return ImpactSpeedMs >= 0.0f && ImpactSpeedMs < 150.0f;
}

void AIbbVehiclePawn::ServerValidateVehicleHit_Implementation(float ImpactSpeedMs)
{
    DamagePercent = FMath::Clamp(DamagePercent + ImpactSpeedMs * 1.4f, 0.0f, 100.0f);
}
