#include "IbbCityDrive.h"

void FIbbCityDriveModule::StartupModule()
{
    UE_LOG(LogTemp, Log, TEXT("IBB CITY DRIVE module started."));
}

void FIbbCityDriveModule::ShutdownModule()
{
    UE_LOG(LogTemp, Log, TEXT("IBB CITY DRIVE module shut down."));
}

IMPLEMENT_PRIMARY_GAME_MODULE(FIbbCityDriveModule, IbbCityDrive, "IbbCityDrive");
