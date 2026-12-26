#pragma once

#include "CoreMinimal.h"
#include "WheeledVehiclePawn.h"
#include "IbbVehiclePawn.generated.h"

class USpringArmComponent;
class UCameraComponent;
class UInputMappingContext;
class UInputAction;
struct FInputActionValue;

UENUM(BlueprintType)
enum class EIbbCameraMode : uint8
{
    Chase,
    Cockpit,
    Driver,
    Orbit,
    Side
};

UENUM(BlueprintType)
enum class EIbbTransmissionMode : uint8
{
    Automatic,
    Manual
};

/**
 * Milestone 1 base vehicle pawn using Chaos Vehicles.
 * Supports replication hooks for authoritative dedicated-server validation,
 * fuel consumption, impact damage, headlights, horn, and 5 cameras.
 */
UCLASS()
class IBBCITYDRIVE_API AIbbVehiclePawn : public AWheeledVehiclePawn
{
    GENERATED_BODY()

public:
    AIbbVehiclePawn();

    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    UFUNCTION(BlueprintCallable, Category = "Ibb|Vehicle")
    void CycleCameraMode();

    UFUNCTION(BlueprintCallable, Category = "Ibb|Vehicle")
    void ToggleHeadlights();

    UFUNCTION(BlueprintCallable, Category = "Ibb|Vehicle")
    void RefuelAndRepair();

    UFUNCTION(BlueprintPure, Category = "Ibb|Vehicle")
    float GetSpeedKmh() const;

    UFUNCTION(BlueprintPure, Category = "Ibb|Vehicle")
    float GetFuelPercent() const { return FuelPercent; }

    UFUNCTION(BlueprintPure, Category = "Ibb|Vehicle")
    float GetDamagePercent() const { return DamagePercent; }

    UFUNCTION(BlueprintPure, Category = "Ibb|Vehicle")
    bool AreHeadlightsOn() const { return bHeadlightsOn; }

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|Camera")
    TObjectPtr<USpringArmComponent> ChaseSpringArm;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|Camera")
    TObjectPtr<UCameraComponent> ChaseCamera;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|Camera")
    TObjectPtr<UCameraComponent> CockpitCamera;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Ibb|Input")
    TObjectPtr<UInputMappingContext> DrivingMappingContext;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Ibb|Input")
    TObjectPtr<UInputAction> ThrottleAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Ibb|Input")
    TObjectPtr<UInputAction> BrakeAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Ibb|Input")
    TObjectPtr<UInputAction> SteeringAction;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Ibb|Input")
    TObjectPtr<UInputAction> HandbrakeAction;

    UPROPERTY(Replicated, EditAnywhere, BlueprintReadWrite, Category = "Ibb|Specs")
    float FuelCapacityLiters = 93.0f;

    UPROPERTY(Replicated, VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|State")
    float FuelPercent = 100.0f;

    UPROPERTY(Replicated, VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|State")
    float DamagePercent = 0.0f;

    UPROPERTY(Replicated, VisibleAnywhere, BlueprintReadOnly, Category = "Ibb|State")
    bool bHeadlightsOn = false;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Ibb|State")
    EIbbCameraMode CameraMode = EIbbCameraMode::Chase;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Ibb|State")
    EIbbTransmissionMode TransmissionMode = EIbbTransmissionMode::Automatic;

    void ApplyThrottle(const FInputActionValue& Value);
    void ApplyBrake(const FInputActionValue& Value);
    void ApplySteering(const FInputActionValue& Value);
    void StartHandbrake();
    void StopHandbrake();

    UFUNCTION(Server, Reliable, WithValidation)
    void ServerValidateVehicleHit(float ImpactSpeedMs);

    UFUNCTION()
    void OnChassisHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp,
        FVector NormalImpulse, const FHitResult& Hit);
};
