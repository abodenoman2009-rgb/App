#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "IbbGameMode.generated.h"

UENUM(BlueprintType)
enum class EIbbSessionMode : uint8
{
    FreeRoam,
    StreetRace,
    MountainClimb,
    Taxi,
    Cargo,
    MultiplayerLobby
};

UCLASS()
class IBBCITYDRIVE_API AIbbGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    AIbbGameMode();

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Ibb|Rules")
    EIbbSessionMode SessionMode = EIbbSessionMode::FreeRoam;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Ibb|Rules")
    FString DefaultLanguage = TEXT("ar");

    UFUNCTION(BlueprintCallable, Category = "Ibb|Rules")
    void StartRaceCountdown(int32 Seconds = 3);
};
